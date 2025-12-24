'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase-browser';
import Link from 'next/link';

const ADMIN_EMAIL = 'marcelorl@gmail.com';
const BATCH_SIZE = 15;
const COLORS = ['#FFF7ED','#ECFEFF','#F0FDF4','#FEFCE8','#EEF2FF','#FAE8FF','#FFE4E6','#E0F2FE','#DCFCE7','#FFFBEB'];

type Word = { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };

export default function SeedPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [words, setWords] = useState<Word[]>([]);
  const [todo, setTodo] = useState<Word[]>([]);
  const [done, setDone] = useState<number>(0);
  const [skipped, setSkipped] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [scanning, setScanning] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    (async () => {
      setScanning(true);
      const { data: auth } = await supabase.auth.getUser();
      setMe({ id: auth.user?.id ?? null, email: auth.user?.email ?? null });

      const wRes = await supabase
        .from('words')
        .select('id,hanzi,pinyin,meaning,hsk_level')
        .eq('hsk_level', 1)
        .order('id', { ascending: true })
        .limit(1000);
      if (wRes.error) { setLog(l => [...l, 'Error loading words: '+wRes.error!.message]); setScanning(false); return; }
      const ws = (wRes.data ?? []) as Word[];
      setWords(ws);
      if (ws.length === 0) { setTodo([]); setScanning(false); return; }

      // which word_ids already have mems
      const ids = ws.map(w => w.id);
      const chunk = <T,>(arr:T[], n:number)=>arr.reduce<T[][]>((a,_,i)=>i%n?a:([...a,arr.slice(i,i+n)]),[]);
      const chunks = chunk(ids, 200);
      const existing = new Set<number>();
      for (const ch of chunks) {
        const mRes = await supabase.from('memes').select('word_id').in('word_id', ch);
        if (mRes.error) { setLog(l => [...l, 'Error scanning memes: '+mRes.error!.message]); continue; }
        (mRes.data ?? []).forEach((row:any) => { if (row.word_id != null) existing.add(row.word_id); });
      }
      setTodo(ws.filter(w => !existing.has(w.id)));
      setScanning(false);
    })();
  }, []);

  const isAdmin = useMemo(() => me.email === ADMIN_EMAIL, [me.email]);

  const seedBatch = async () => {
    if (!isAdmin) { alert('Admin only'); return; }
    if (busy || todo.length === 0) return;

    setBusy(true);
    try {
      const canvas = canvasRef.current ?? document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) { alert('Canvas not supported'); return; }
      const W = 800, H = 800;
      canvas.width = W; canvas.height = H;

      const batch = todo.slice(0, BATCH_SIZE);
      let did = 0, skip = 0;

      for (const word of batch) {
        // race recheck
        const re = await supabase.from('memes').select('id').eq('word_id', word.id).limit(1);
        if (!re.error && (re.data ?? []).length > 0) { skip++; continue; }

        const bg = COLORS[(word.id + word.hanzi.length) % COLORS.length];
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = '#111'; ctx.textAlign = 'center';
        ctx.font = 'bold 180px Arial'; ctx.fillText(word.hanzi, W/2, 320);
        ctx.font = 'bold 48px Arial';  ctx.fillText(word.pinyin, W/2, 420);

        ctx.font = '32px Arial';
        for (const line of wrapText(ctx, word.meaning, W - 120)) {
          const y = 500 + 44 * (wrapText(ctx, word.meaning, W - 120).indexOf(line));
          ctx.fillText(line, W/2, y);
        }

        ctx.font = '24px Arial'; ctx.fillText('HSK 1 • Starter mem', W/2, H - 40);

        const blob: Blob | null = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
        if (!blob) { setLog(l => [...l, `Skip (${word.hanzi}): render failed`]); skip++; continue; }

        const fileName = `seed/hsk1/${word.id}.png`;
        const up = await supabase.storage.from('memes').upload(fileName, blob, { contentType: 'image/png', upsert: true });
        if (up.error) { setLog(l => [...l, `Upload failed (${word.hanzi}): ${up.error.message}`]); skip++; continue; }

        const pub = supabase.storage.from('memes').getPublicUrl(up.data.path);
        const imageUrl = pub.data.publicUrl;

        // include user_id and starter=true
        const ins = await supabase.from('memes').insert({
          user_id: me.id,
          word_id: word.id,
          image_url: imageUrl,
          caption: `${word.hanzi} • ${word.pinyin} — ${word.meaning}`,
          hidden: false,
          starter: true
        });
        if (ins.error) { setLog(l => [...l, `Insert failed (${word.hanzi}): ${ins.error.message}`]); skip++; continue; }

        did++; setDone(prev => prev + 1);
      }

      setTodo(prev => prev.slice(batch.length));
      setSkipped(prev => prev + skip);
      setLog(l => [...l, `Batch done: created ${did}, skipped ${skip}`]);
    } finally { setBusy(false); }
  };

  function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = text.split(' ');
    const lines: string[] = []; let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else { line = test; }
    }
    if (line) lines.push(line);
    return lines.slice(0, 3);
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-2">HSK1 Starter Mem Seeder</h1>
      <p className="text-sm opacity-80">
        Logged in as <b>{me.email || 'anonymous'}</b> {isAdmin ? '(admin)' : '(not admin)'}
      </p>

      <div className="mt-4 p-3 border rounded bg-white">
        <p>Total HSK1 words: <b>{words.length}</b></p>
        {scanning ? (
          <p>Scanning existing mems…</p>
        ) : (
          <>
            <p>Still to seed (no mems yet): <b>{todo.length}</b></p>
            <p>Created this session: <b>{done}</b> • Skipped: <b>{skipped}</b></p>
            <div className="mt-3 flex gap-2">
              <button
                className="px-3 py-2 border rounded bg-black text-white disabled:opacity-50"
                onClick={seedBatch}
                disabled={!isAdmin || busy || todo.length === 0}
              >
                {busy ? 'Seeding…' : `Seed next ${Math.min(BATCH_SIZE, Math.max(todo.length, 0))}`}
              </button>
              <Link className="px-3 py-2 border rounded" href="/study">Go to Study</Link>
              <Link className="px-3 py-2 border rounded" href="/feed">Go to Feed</Link>
            </div>
          </>
        )}
      </div>

      <div className="mt-4 text-xs whitespace-pre-wrap">
        {log.map((line, i) => <div key={i}>• {line}</div>)}
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </main>
  );
}
