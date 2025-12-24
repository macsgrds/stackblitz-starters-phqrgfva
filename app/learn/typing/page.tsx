// app/learn/typing/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../../lib/supabase-browser';
import TtsTriple from '../../../components/TtsTriple';
import TtsButton from '../../../components/TtsButton';
import ToneKeypad from '../../../components/ToneKeypad';
import { numberToTone, normalizeForCompare } from '../../../components/Pinyin';

type Drill = { word_id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };

function scheduleSuccess(prev: {
  ease:number; interval_days:number; reps:number; lapses:number; streak_correct:number;
}) {
  let { ease:e, interval_days, reps, lapses, streak_correct } = prev;
  reps += 1;
  streak_correct += 1;
  if (interval_days === 0) interval_days = 1;
  else if (interval_days === 1) interval_days = 3;
  else interval_days = Math.round(interval_days * (e + 0.1));
  e = e + 0.1;
  const next = new Date(); next.setDate(next.getDate() + interval_days);
  return { ease:e, interval_days, reps, lapses, streak_correct, next_due: next.toISOString(), stage: interval_days < 7 ? 1 : 2, difficult:false };
}

export default function LearnTypingPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [queue, setQueue] = useState<Drill[]>([]);
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [msg, setMsg] = useState<string|null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string|null>(null);

  const current = useMemo(() => queue[idx] || null, [queue, idx]);

  useEffect(() => {
    (async () => {
      setLoading(true); setErr(null);
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setErr('Please log in.'); setLoading(false); return; }
      setMe({ id: auth.user.id, email: auth.user.email });

      // fetch up to 20 newly planted words (reps = 0)
      const { data, error } = await supabase
        .from('user_word_srs')
        .select(`
          word_id, reps, ease, interval_days, lapses, streak_correct,
          words ( id, hanzi, pinyin, meaning, hsk_level )
        `)
        .eq('user_id', auth.user.id)
        .eq('reps', 0)
        .order('word_id', { ascending: true })
        .limit(20);

      if (error) { setErr(error.message); setLoading(false); return; }

      const drills = (data ?? []).map((r:any) => ({
        word_id: r.words.id,
        hanzi: r.words.hanzi,
        pinyin: r.words.pinyin,
        meaning: r.words.meaning,
        hsk_level: r.words.hsk_level
      })) as Drill[];

      setQueue(drills);
      setIdx(0);
      setTyped('');
      setMsg(null);
      setLoading(false);
    })();
  }, []);

  const check = async () => {
    if (!me.id || !current) return;
    const target = current.pinyin.trim();
    const user = typed.trim();

    const ok =
      normalizeForCompare(user) === normalizeForCompare(target) ||
      normalizeForCompare(numberToTone(user)) === normalizeForCompare(target);

    if (ok) {
      // bump SRS a bit so it appears in /review later
      const { data: prevRow } = await supabase.from('user_word_srs')
        .select('ease, interval_days, reps, lapses, streak_correct')
        .eq('user_id', me.id).eq('word_id', current.word_id).maybeSingle();
      const prev = prevRow ?? { ease:2.5, interval_days:0, reps:0, lapses:0, streak_correct:0 };
      const upd = scheduleSuccess(prev as any);
      await supabase.from('user_word_srs').update(upd).eq('user_id', me.id).eq('word_id', current.word_id);

      setMsg('Correct! ✅');
      setTimeout(() => {
        setMsg(null);
        setTyped('');
        setIdx(i => i + 1);
      }, 350);
    } else {
      setMsg('Try again ❌');
      setTyped('');
    }
  };

  if (loading) return <main className="max-w-3xl mx-auto">Loading…</main>;
  if (err) return <main className="max-w-3xl mx-auto text-red-600">{err}</main>;

  return (
    <main className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-2">
        <h1 className="text-2xl font-semibold">Learn – Typing drill</h1>
        <div className="ml-auto text-sm">
          <Link href="/learn" className="underline">Back to Learn</Link>
        </div>
      </div>

      {!current && (
        <div className="p-4 border rounded bg-white">
          No newly added words to drill (reps = 0). Add some on <Link href="/learn" className="underline">/learn</Link>, then come back.
        </div>
      )}

      {current && (
        <div className="border rounded bg-white p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="text-3xl">{current.hanzi}</div>
            <div className="ml-auto">
              <TtsTriple text={current.hanzi} />
            </div>
          </div>
          <div className="opacity-70 mb-3">HSK {current.hsk_level} • {idx+1}/{queue.length}</div>

          <div className="mb-2 text-sm opacity-70">Type the pinyin:</div>
          <input
            data-pinyin
            className="w-full border rounded px-3 py-2"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder="e.g., ài  (also accepts ai4)"
            autoFocus
          />
          <ToneKeypad value={typed} onChange={setTyped} />

          <div className="mt-3 flex items-center gap-2">
            <button className="px-3 py-1 border rounded bg-white" onClick={check}>Check</button>
            <button className="px-3 py-1 border rounded bg-white" onClick={() => setTyped(current.pinyin)}>Show answer</button>
            <TtsButton text={current.pinyin} lang="zh-CN" title="Play pinyin" className="px-2 py-1 border rounded bg-white text-sm" />
            <button className="ml-auto px-3 py-1 border rounded bg-white" onClick={() => setIdx(i => i + 1)}>Skip →</button>
          </div>

          {msg && <div className="mt-3 text-sm">{msg}</div>}
        </div>
      )}
    </main>
  );
}
