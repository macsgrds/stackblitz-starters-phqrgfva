// app/create/page.tsx
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../lib/supabase-browser';

type Word = { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };

export default function CreateMemePage() {
  const sp = useSearchParams();
  const router = useRouter();

  const wordId = useMemo(() => {
    const raw = sp.get('word_id');
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : null;
  }, [sp]);

  const returnTo = sp.get('return_to') || '';

  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [word, setWord] = useState<Word|null>(null);

  const [bgFile, setBgFile] = useState<File|null>(null);
  const [bgColor, setBgColor] = useState<string>('#ffffff');

  const [topText, setTopText] = useState('');
  const [bottomText, setBottomText] = useState('');
  const [fontSize, setFontSize] = useState<number>(42);

  const canvasRef = useRef<HTMLCanvasElement|null>(null);
  const [posting, setPosting] = useState(false);
  const [msg, setMsg] = useState<string| null>(null);
  const [err, setErr] = useState<string| null>(null);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      setMe({ id: auth.user.id, email: auth.user.email });

      if (wordId != null) {
        const { data } = await supabase
          .from('words').select('id,hanzi,pinyin,meaning,hsk_level')
          .eq('id', wordId).maybeSingle();
        if (data) setWord(data as unknown as Word);
      }
    })();
  }, [wordId]);

  const draw = async () => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const W = 800, H = 800;
    canvas.width = W; canvas.height = H;

    // background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0,0,W,H);

    // image if provided
    if (bgFile) {
      const imgUrl = URL.createObjectURL(bgFile);
      const img = await new Promise<HTMLImageElement>((res) => {
        const im = new Image();
        im.onload = () => res(im);
        im.src = imgUrl;
      });
      // contain fit
      const scale = Math.min(W / img.width, H / img.height);
      const w = img.width * scale, h = img.height * scale;
      const x = (W - w) / 2, y = (H - h) / 2;
      ctx.drawImage(img, x, y, w, h);
      URL.revokeObjectURL(imgUrl);
    }

    // text
    ctx.font = `bold ${fontSize}px Impact, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(6, Math.round(fontSize/8));
    ctx.strokeStyle = 'black';
    ctx.fillStyle = 'white';

    const pad = 24;

    const strokeFill = (text:string, x:number, y:number) => {
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    };

    if (topText) {
      strokeFill(topText.toUpperCase(), W/2, pad + fontSize);
    }
    if (bottomText) {
      strokeFill(bottomText.toUpperCase(), W/2, H - pad);
    }

    // word label (small footer)
    if (word) {
      ctx.font = 'bold 28px Arial';
      ctx.lineWidth = 4;
      const label = `${word.hanzi} • ${word.pinyin} — ${word.meaning}`;
      strokeFill(label, W/2, H - 60);
    }
  };

  useEffect(() => {
    if (!canvasRef.current) return;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bgFile, bgColor, topText, bottomText, fontSize, word]);

  const dataURLtoBlob = (dataUrl:string) => {
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/png';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8 = new Uint8Array(n);
    while (n--) u8[n] = bstr.charCodeAt(n);
    return new Blob([u8], { type: mime });
  };

  const exportPng = () => {
    const url = canvasRef.current!.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = (word ? `${word.hanzi}` : 'meme') + '.png';
    a.click();
  };

  const postToCommunity = async () => {
    if (!me.id) { setErr('Please log in.'); return; }
    setPosting(true); setErr(null); setMsg(null);
    try {
      const png = canvasRef.current!.toDataURL('image/png');
      const blob = dataURLtoBlob(png);
      const filename = `meme_${Date.now()}.png`;

      const { data: up, error: upErr } = await supabase.storage
        .from('memes')
        .upload(`${me.id}/${filename}`, blob, { contentType: 'image/png', upsert: false });
      if (upErr) throw upErr;

      const publicUrl = supabase.storage.from('memes').getPublicUrl(up.path).data.publicUrl;

      const payload = {
        user_id: me.id,
        word_id: word?.id ?? null,
        image_url: publicUrl,
        top_text: topText,
        bottom_text: bottomText,
        font_size: fontSize,
        created_at: new Date().toISOString()
      };

      const { error: insErr } = await supabase.from('memes').insert(payload);
      if (insErr) throw insErr;

      setMsg('Posted! ✅');

      // redirect back if a return path was provided
      if (returnTo) {
        // small delay to let user see the success
        setTimeout(() => {
          try { window.location.href = returnTo; } catch { router.push(returnTo); }
        }, 300);
      }
    } catch (e:any) {
      setErr(e.message ?? 'Failed to post.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <main className="max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-2">
        <h1 className="text-2xl font-semibold">Create Meme</h1>
        {word && <span className="ml-auto text-sm opacity-70">{word.hanzi} • {word.pinyin} — {word.meaning}</span>}
      </div>

      <div className="grid gap-3">
        <div className="border rounded bg-white p-3">
          <div className="mb-2 text-sm opacity-70">Upload an image, or pick a solid colour.</div>
          <div className="flex flex-wrap gap-3 items-center">
            <label className="text-sm">
              <span className="mr-2">Background image</span>
              <input type="file" accept="image/*" onChange={(e) => setBgFile(e.target.files?.[0] ?? null)} />
            </label>
            <div className="flex items-center gap-2">
              <span className="opacity-70 text-sm">Or choose a solid color:</span>
              <input type="color" value={bgColor} onChange={(e)=>setBgColor(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="border rounded bg-white p-3">
          <div className="grid gap-2">
            <label className="text-sm">
              Top text
              <input className="w-full border rounded px-3 py-2" value={topText} onChange={e=>setTopText(e.target.value)} placeholder="E.g., WHEN YOU FINALLY GET TONES…" />
            </label>
            <label className="text-sm">
              Bottom text
              <input className="w-full border rounded px-3 py-2" value={bottomText} onChange={e=>setBottomText(e.target.value)} placeholder="Punchline here" />
            </label>
            <label className="text-sm">
              Font size: {fontSize}px
              <input type="range" min={24} max={64} step={1} value={fontSize} onChange={e=>setFontSize(Number(e.target.value))} />
            </label>
          </div>
        </div>

        <div className="border rounded bg-white p-3">
          <canvas ref={canvasRef} className="w-full h-auto border rounded" />
          <div className="mt-2 flex gap-2">
            <button className="px-3 py-1 border rounded bg-white" onClick={exportPng}>Export PNG</button>
            <button className="px-3 py-1 border rounded bg-white" disabled={posting} onClick={postToCommunity}>
              {posting ? 'Posting…' : 'Post to community'}
            </button>
            {returnTo ? (
              <Link href={returnTo} className="ml-auto underline text-sm">Back</Link>
            ) : (
              <Link href="/feed" className="ml-auto underline text-sm">Open feed</Link>
            )}
          </div>
          {msg && <div className="mt-2 text-emerald-700 text-sm">{msg}</div>}
          {err && <div className="mt-2 text-red-600 text-sm">{err}</div>}
        </div>
      </div>
    </main>
  );
}
