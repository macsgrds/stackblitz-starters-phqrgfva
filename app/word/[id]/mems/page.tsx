'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../../../lib/supabase-browser';
import { stageEmoji } from '../../../../lib/progressTheme';

type Word = { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };
type Meme = {
  id:number; image_url:string; caption:string|null; vote_count:number;
  created_at:string; hidden:boolean|null; word_id:number; author_id:string|null; starter:boolean;
};
type Srs = {
  ease:number|null; interval_days:number|null; reps:number|null; lapses:number|null;
  next_due:string|null; stage:number|null; streak_correct:number|null; difficult:boolean|null;
};

export default function WordMemsPage() {
  const params = useParams<{ id: string }>();
  const wordId = Number(params.id);

  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [word, setWord] = useState<Word | null>(null);
  const [memes, setMemes] = useState<Meme[]>([]);
  const [prefId, setPrefId] = useState<number | null>(null);
  const [srs, setSrs] = useState<Srs | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string|null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true); setErr(null);

      // who am I
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) setMe({ id:auth.user.id, email:auth.user.email });

      // word
      const { data: w, error: wErr } = await supabase
        .from('words')
        .select('id,hanzi,pinyin,meaning,hsk_level')
        .eq('id', wordId)
        .maybeSingle();
      if (wErr) { setErr(wErr.message); setLoading(false); return; }
      setWord(w as any);

      // memes (visible first)
      const { data: ms, error: mErr } = await supabase
        .from('memes_with_author')
        .select('id,image_url,caption,vote_count,created_at,hidden,word_id,starter')
        .eq('word_id', wordId)
        .or('hidden.is.null,hidden.eq.false')
        .order('vote_count', { ascending: false })
        .order('created_at', { ascending: false });
      if (mErr) { setErr(mErr.message); setLoading(false); return; }
      setMemes((ms ?? []) as any);

      // my preferred meme
      if (auth.user) {
        const { data: pref } = await supabase
          .from('user_word_prefs')
          .select('meme_id')
          .eq('user_id', auth.user.id)
          .eq('word_id', wordId)
          .maybeSingle();
        setPrefId((pref as any)?.meme_id ?? null);

        // my SRS row (to show lapses/difficult/stage)
        const { data: s } = await supabase
          .from('user_word_srs')
          .select('ease,interval_days,reps,lapses,next_due,stage,streak_correct,difficult')
          .eq('user_id', auth.user.id)
          .eq('word_id', wordId)
          .maybeSingle();
        setSrs(s as any);
      }

      setLoading(false);
    })();
  }, [wordId]);

  const onVote = async (memeId:number, dir:'up'|'down'='up') => {
    if (!me.id) return alert('Please log in to vote.');
    setBusy(true);
    try {
      // simple: upvote = +1, (down not shown in UI for now)
      await supabase.rpc('vote_meme', { p_meme_id: memeId, p_delta: dir === 'up' ? 1 : -1 });
      // refresh local list
      const { data: ms } = await supabase
        .from('memes_with_author')
        .select('id,image_url,caption,vote_count,created_at,hidden,word_id,starter')
        .eq('word_id', wordId)
        .or('hidden.is.null,hidden.eq.false')
        .order('vote_count', { ascending: false })
        .order('created_at', { ascending: false });
      setMemes((ms ?? []) as any);
    } finally {
      setBusy(false);
    }
  };

  const onSetPreferred = async (memeId:number|null) => {
    if (!me.id) return alert('Please log in to choose a mem.');
    setBusy(true);
    try {
      if (memeId == null) {
        // clear preference
        await supabase.from('user_word_prefs')
          .delete()
          .eq('user_id', me.id)
          .eq('word_id', wordId);
        setPrefId(null);
      } else {
        // upsert preference
        await supabase.from('user_word_prefs').upsert({
          user_id: me.id, word_id: wordId, meme_id: memeId
        }, { onConflict: 'user_id,word_id' });
        setPrefId(memeId);
      }
    } finally {
      setBusy(false);
    }
  };

  const onToggleDifficult = async () => {
    if (!me.id) return alert('Please log in.');
    setBusy(true);
    try {
      // Flip difficult flag; also make it due sooner to emphasise frequency
      const now = new Date();
      const dueSoon = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString(); // 4h
      const newDiff = !(srs?.difficult ?? false);
      await supabase.from('user_word_srs').upsert({
        user_id: me.id,
        word_id: wordId,
        difficult: newDiff,
        next_due: dueSoon
      }, { onConflict: 'user_id,word_id' });

      const { data: s } = await supabase
        .from('user_word_srs')
        .select('ease,interval_days,reps,lapses,next_due,stage,streak_correct,difficult')
        .eq('user_id', me.id)
        .eq('word_id', wordId)
        .maybeSingle();
      setSrs(s as any);
    } finally {
      setBusy(false);
    }
  };

  const nudgeToPickMem = useMemo(() => {
    const lapses = srs?.lapses ?? 0;
    return lapses >= 1 && (prefId == null);
  }, [srs?.lapses, prefId]);

  if (loading) return <main className="p-6">Loading…</main>;
  if (err) return <main className="p-6 text-red-600">Error: {err}</main>;
  if (!word) return <main className="p-6">Not found.</main>;

  return (
    <main className="max-w-4xl mx-auto">
      {/* Word header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="text-3xl">{word.hanzi}</div>
        <div className="opacity-70">{word.pinyin}</div>
        <div className="opacity-80">{word.meaning}</div>
        <div className="ml-auto text-sm">
          {srs?.stage != null && <span className="mr-2">{stageEmoji(srs.stage)}</span>}
          {srs && (
            <span className="text-xs opacity-60">
              {srs.difficult ? '• Difficult' : ''} {srs.lapses ? `• Lapses ${srs.lapses}` : ''}
            </span>
          )}
        </div>
      </div>

      {/* Nudge after mistakes */}
      {nudgeToPickMem && (
        <div className="p-3 mb-4 border rounded bg-yellow-50 text-sm">
          Missed this one before — picking a better mem can help. Select a favourite below.
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3 mb-4">
        <Link
          href={`/create?word_id=${word.id}&hanzi=${encodeURIComponent(word.hanzi)}&pinyin=${encodeURIComponent(word.pinyin)}&meaning=${encodeURIComponent(word.meaning)}`}
          className="px-3 py-2 border rounded bg-white"
        >
          + Create a mem
        </Link>
        <button
          className={`px-3 py-2 border rounded ${srs?.difficult ? 'bg-red-50 border-red-300' : 'bg-white'}`}
          onClick={onToggleDifficult}
          disabled={busy || !me.id}
          title="Mark difficult → shows more often in reviews"
        >
          {srs?.difficult ? 'Unmark difficult' : 'Mark difficult'}
        </button>
        <Link href="/review" className="px-3 py-2 border rounded bg-white ml-auto">Go to Review</Link>
      </div>

      {/* Mems list */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {memes.map(m => (
          <div key={m.id} className="border rounded-lg bg-white overflow-hidden">
            <div className="relative">
              {m.starter && (
                <span className="absolute top-2 left-2 text-[11px] px-2 py-0.5 bg-yellow-200 border rounded">⭐ Starter</span>
              )}
              <img src={m.image_url} alt={m.caption || 'meme'} className="w-full aspect-square object-cover" />
            </div>
            <div className="p-3">
              {m.caption && <div className="text-sm mb-2">{m.caption}</div>}
              <div className="text-xs opacity-60 mb-2">👍 {m.vote_count ?? 0}</div>

              <div className="flex items-center gap-2">
                <button
                  className="px-2 py-1 border rounded text-sm"
                  disabled={busy || !me.id}
                  onClick={() => onVote(m.id, 'up')}
                >
                  Upvote
                </button>

                {/* Preferred chooser */}
                <label className="ml-auto flex items-center gap-1 text-sm">
                  <input
                    type="radio"
                    name="preferred"
                    checked={prefId === m.id}
                    onChange={() => onSetPreferred(m.id)}
                    disabled={busy || !me.id}
                  />
                  Preferred
                </label>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Clear preference */}
      {me.id && (
        <div className="mt-4">
          <button
            className="px-3 py-2 border rounded bg-white text-sm"
            onClick={() => onSetPreferred(null)}
            disabled={busy || prefId === null}
          >
            Clear preferred mem
          </button>
        </div>
      )}
    </main>
  );
}
