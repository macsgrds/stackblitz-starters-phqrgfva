// app/m/[id]/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabase-browser';

type Meme = {
  id: number;
  image_url: string;
  top_text: string | null;
  bottom_text: string | null;
  word_id: number;
  author_id: string | null; // your table uses user_id; the view aliases to author_id
  created_at: string;
  starter?: boolean | null;
  score?: number | null;
  word?: { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };
  author?: { username: string | null; display_name: string | null };
};

export default function MemePage() {
  const params = useParams();
  const router = useRouter();
  const memeId = useMemo(() => {
    const raw = Array.isArray(params.id) ? params.id[0] : params.id;
    const n = parseInt(String(raw), 10);
    return Number.isFinite(n) ? n : NaN;
  }, [params.id]);

  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [meme, setMeme] = useState<Meme | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [voted, setVoted] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setErr(null);

      if (!Number.isFinite(memeId)) {
        setErr('Invalid meme id.');
        setLoading(false);
        return;
      }

      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) setMe({ id: auth.user.id, email: auth.user.email });

      // Load meme (prefer counts view; fallback to base table)
      let core: Meme | null = null;

      const v = await supabase
        .from('memes_with_counts')
        .select('*')
        .eq('id', memeId)
        .limit(1)
        .single();

      if (!v.error && v.data) {
        core = v.data as unknown as Meme;
      } else {
        const m = await supabase
          .from('memes')
          .select('id,image_url,top_text,bottom_text,word_id,created_at,starter,user_id')
          .eq('id', memeId)
          .limit(1)
          .single();
        if (!m.error && m.data) {
          const base = m.data as any;
          core = {
            id: base.id,
            image_url: base.image_url,
            top_text: base.top_text,
            bottom_text: base.bottom_text,
            word_id: base.word_id,
            author_id: base.user_id ?? null,
            created_at: base.created_at,
            starter: base.starter ?? false,
            score: undefined
          };
        }
        if (m.error && m.error.message) setErr(`Load error: ${m.error.message}`);
        if (v.error && v.error.message && !m.error) setErr(`Load error: ${v.error.message}`);
      }

      if (!core) {
        setLoading(false);
        return;
      }

      // Attach word + author (best effort)
      const [{ data: w }, { data: a }] = await Promise.all([
        supabase
          .from('words')
          .select('id,hanzi,pinyin,meaning,hsk_level')
          .eq('id', core.word_id)
          .maybeSingle(),
        core.author_id
          ? supabase
              .from('profiles')
              .select('username,display_name')
              .eq('user_id', core.author_id)
              .maybeSingle()
          : Promise.resolve({ data: null })
      ]);
      core.word = w ?? undefined;
      core.author = a ?? undefined;

      if (auth.user) {
        const mv = await supabase
          .from('meme_votes')
          .select('meme_id')
          .eq('meme_id', memeId)
          .eq('user_id', auth.user.id)
          .maybeSingle();
        setVoted(!!mv.data);
      }

      setMeme(core);
      setLoading(false);
    })();
  }, [memeId]);

  const doVote = async () => {
    if (!me.id || !meme || voted) return;
    const r = await supabase
      .from('meme_votes')
      .insert({ meme_id: meme.id, user_id: me.id })
      .select()
      .single();
    if (!r.error) {
      setVoted(true);
      setMeme(m => (m ? { ...m, score: (m.score ?? 0) + 1 } : m));
    }
  };

  const setPreferred = async () => {
    if (!me.id || !meme) return;
    await supabase.from('user_preferred_mems').upsert(
      { user_id: me.id, word_id: meme.word_id, meme_id: meme.id },
      { onConflict: 'user_id,word_id' }
    );
    alert('Set as preferred mem for this word.');
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(window.location.href); alert('Link copied!'); }
    catch { alert('Could not copy link.'); }
  };

  const shareNative = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: meme?.word ? `${meme.word.hanzi} • ${meme.word.pinyin}` : 'HSK Meme',
          text: meme?.top_text || meme?.bottom_text || '',
          url: window.location.href
        });
      } else {
        await copyLink();
      }
    } catch {}
  };

  const reportMeme = async () => {
    if (!me.id || !meme) { alert('Please log in.'); return; }
    const reason = prompt('Why are you reporting this mem?');
    if (!reason) return;
    const ins = await supabase
      .from('meme_reports')
      .insert({ meme_id: meme.id, reporter_id: me.id, reason })
      .select()
      .single();
    if (ins.error) alert(`Could not file report: ${ins.error.message}`);
    else alert('Report filed. Thank you.');
  };

  const deleteMeme = async () => {
    if (!me.id || !meme) return;
    if (me.id !== meme.author_id) { alert('Only the author can delete this mem.'); return; }
    if (!confirm('Delete this mem permanently?')) return;
    const del = await supabase.from('memes').delete().eq('id', meme.id);
    if (del.error) { alert(`Delete failed: ${del.error.message}`); return; }
    alert('Deleted.');
    router.push('/feed');
  };

  return (
    <main className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-3">
        <h1 className="text-2xl font-semibold">Meme</h1>
        <Link href="/feed" className="ml-auto underline text-sm">Back to Feed</Link>
      </div>

      {loading && <div>Loading…</div>}
      {!loading && !meme && (
        <div>
          <div className="text-red-600 mb-2">Meme not found.</div>
          {err && <div className="text-xs opacity-70">Details: {err}</div>}
        </div>
      )}

      {meme && (
        <div className="border rounded bg-white overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={meme.image_url} alt="" className="w-full object-contain max-h-[70vh] bg-black/5" />
          <div className="p-4">
            {(meme.top_text || meme.bottom_text) && (
              <div className="mb-2 text-sm opacity-80">
                {(meme.top_text ?? '')}{meme.top_text && meme.bottom_text ? ' / ' : ''}{meme.bottom_text ?? ''}
              </div>
            )}
            {meme.word && (
              <div className="mb-3">
                <div className="text-xl">{meme.word.hanzi}</div>
                <div className="text-sm opacity-70">{meme.word.pinyin} — {meme.word.meaning} (HSK {meme.word.hsk_level})</div>
                <Link href={`/word/${meme.word.id}/mems`} className="underline text-sm">See all mems for this word</Link>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={doVote} className="px-3 py-1 border rounded bg-white">
                👍 {voted ? 'Voted' : 'Upvote'} {typeof meme.score === 'number' ? `(${meme.score})` : ''}
              </button>
              <button onClick={setPreferred} className="px-3 py-1 border rounded bg-white">Set as preferred</button>
              <button onClick={shareNative} className="px-3 py-1 border rounded bg-white">Share</button>
              <button onClick={copyLink} className="px-3 py-1 border rounded bg-white">Copy link</button>
              <button onClick={reportMeme} className="px-3 py-1 border rounded bg-white">Report</button>
              {me.id && me.id === meme.author_id && (
                <>
                  <Link href={`/m/${meme.id}/edit`} className="px-3 py-1 border rounded bg-white">Edit</Link>
                  <button onClick={deleteMeme} className="px-3 py-1 border rounded bg-white">Delete</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

