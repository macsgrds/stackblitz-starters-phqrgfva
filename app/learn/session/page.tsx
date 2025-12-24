// TWO_PHASE_INTERLEAVING_V1: MCQ for whole set, then typing for whole set
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase-browser';
import { hasMandarin, speakWait } from '../../lib/tts';
import { loadAudioPrefs } from '../../lib/prefs';

type Word = {
  id: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  hsk_level: number;
  set_no: number;
};

const ADVANCE_DELAY_MS = 350; // same delay even when muted

function prettyMeaning(s: string) {
  return s
    .replace(/\s*;\s*/g, ' · ')
    .replace(/\s*,\s*/g, ' · ')
    .trim();
}

function normMeaning(s: string) {
  return prettyMeaning(s).toLowerCase();
}

export default function LearnPage() {
  const [me, setMe] = useState<{ id: string | null; email: string | null }>({
    id: null,
    email: null,
  });
  const [mandarinOK, setMandarinOK] = useState(false);
  const [muteAll, setMuteAll] = useState(false);

  const [target, setTarget] = useState(10);
  const [level, setLevel] = useState(1);
  const [setNo, setSetNo] = useState(1);

  const [queue, setQueue] = useState<Word[]>([]); // words to learn in this session
  const [phase, setPhase] = useState<'mcq' | 'type'>('mcq'); // phase 1 = MCQ, phase 2 = typing
  const [idx, setIdx] = useState(0); // index of the current word in queue

  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [typeAnswer, setTypeAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  const [plantedIds, setPlantedIds] = useState<Set<number>>(new Set());
  const [maxSetForLevel, setMaxSetForLevel] = useState<number>(1);

  const [booting, setBooting] = useState(true); // hide UI until data is loaded

  const setSize = queue.length;
  const cur = queue[idx] ?? null;

  useEffect(() => {
    (async () => {
      setBooting(true);

      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) {
        setBooting(false);
        return;
      }

      setMe({ id: auth.user.id, email: auth.user.email });
      setMuteAll(loadAudioPrefs().muteAll);

      // Load prefs
      const pref = await supabase
        .from('user_prefs')
        .select('daily_learn_target,current_hsk_level,current_hsk_set')
        .eq('user_id', auth.user.id)
        .maybeSingle();

      const prefLevel = (!pref.error && pref.data?.current_hsk_level) || 1;
      const prefSet = (!pref.error && pref.data?.current_hsk_set) || 1;
      const prefTarget = (!pref.error && pref.data?.daily_learn_target) || 10;

      setLevel(prefLevel);
      setSetNo(prefSet);
      setTarget(prefTarget);

      // How many sets exist for this level
      const setAgg = await supabase
        .from('words_hsk_sets')
        .select('hsk_level,set_no')
        .eq('hsk_level', prefLevel);

      if (!setAgg.error && setAgg.data?.length) {
        const max = Math.max(
          ...setAgg.data.map((r: any) => (r.set_no as number) ?? 1),
          1,
        );
        setMaxSetForLevel(max);
      } else {
        setMaxSetForLevel(1);
      }

      const wordsFor = async (lvl: number, setNum: number) => {
        return await supabase
          .from('words_hsk_sets')
          .select('id,hanzi,pinyin,meaning,hsk_level,set_no')
          .eq('hsk_level', lvl)
          .eq('set_no', setNum)
          .order('id', { ascending: true });
      };

      // Load saved set; if empty, auto-pick the first non-empty set at this level
      let setToUse = prefSet;
      let load = await wordsFor(prefLevel, setToUse);

      if (!load.error && (load.data ?? []).length === 0) {
        const max = setAgg.data?.length
          ? Math.max(...setAgg.data.map((r: any) => (r.set_no as number) ?? 1), 1)
          : 1;
        let found = 0;
        for (let s = 1; s <= max; s++) {
          const tryLoad = await wordsFor(prefLevel, s);
          if (!tryLoad.error && (tryLoad.data ?? []).length > 0) {
            setToUse = s;
            load = tryLoad;
            found = s;
            break;
          }
        }
        if (found) {
          await supabase
            .from('user_prefs')
            .upsert(
              {
                user_id: auth.user.id,
                current_hsk_level: prefLevel,
                current_hsk_set: setToUse,
              },
              { onConflict: 'user_id' },
            );
          setSetNo(setToUse);
        }
      }

      const full = (load.data ?? []) as Word[];
      const limited = full.slice(0, prefTarget);
      setQueue(limited);

      // Reset session state for this new set
      setPhase('mcq');
      setIdx(0);

      // Planted progress + auto-plant missing
      const ids = full.map((w) => w.id);
      let plantedSet = new Set<number>();
      if (ids.length) {
        const planted = await supabase
          .from('user_word_srs')
          .select('word_id')
          .eq('user_id', auth.user!.id)
          .in('word_id', ids);
        if (!planted.error && planted.data) {
          plantedSet = new Set(planted.data.map((r) => r.word_id as number));
          setPlantedIds(plantedSet);
        }
      }

      if (auth.user && limited.length) {
        const missing = limited.filter((w) => !plantedSet.has(w.id));
        if (missing.length) {
          const rows = missing.map((w) => ({
            user_id: auth.user!.id,
            word_id: w.id,
            stage: 0,
            last_reviewed_at: null,
            next_review_at: null,
          }));
          await supabase
            .from('user_word_srs')
            .upsert(rows, {
              onConflict: 'user_id,word_id',
              ignoreDuplicates: true,
            });
          for (const w of missing) {
            await supabase.rpc('mark_learned_once', {
              p_user_id: auth.user!.id,
              p_word_id: w.id,
            });
          }
          const newSet = new Set(plantedSet);
          for (const w of missing) newSet.add(w.id);
          setPlantedIds(newSet);
        }
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        hasMandarin()
          .then(setMandarinOK)
          .catch(() => setMandarinOK(false));
      }

      setBooting(false);
    })();
  }, []);

  // Build MCQ options whenever we change word in MCQ phase
  useEffect(() => {
    if (phase !== 'mcq') return;
    if (!cur || !setSize) return;

    const pool = queue.slice(0, setSize).filter((x) => x.id !== cur.id);
    const distractors = shuffle(pool)
      .slice(0, 3)
      .map((x) => x.meaning);
    const opts = shuffle([cur.meaning, ...distractors]);

    setChoices(opts);
    setPicked(null);
    setCorrect(null);
    setTypeAnswer('');
  }, [queue, setSize, idx, phase, cur?.id]);

  function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  async function handlePick(option: string) {
    if (!cur || busy || phase !== 'mcq') return;
    setBusy(true);
    const ok = normMeaning(option) === normMeaning(cur.meaning);
    setPicked(option);
    setCorrect(ok);

    const advance = () => {
      const lastInPhase = idx + 1 >= setSize;
      if (lastInPhase) {
        // finished MCQ for whole set → switch to typing phase
        setPhase('type');
        setIdx(0);
      } else {
        setIdx(idx + 1);
      }
      setBusy(false);
    };

    if (ok) {
      if (!muteAll && mandarinOK) {
        try {
          await speakWait(cur.hanzi, 0);
        } catch {
          // ignore TTS errors
        }
      } else {
        await new Promise((r) => setTimeout(r, ADVANCE_DELAY_MS));
      }
      advance();
    } else {
      setTimeout(advance, 250);
    }
  }

  async function submitTyping(e: any) {
    e.preventDefault();
    if (!cur || !me.id || busy || phase !== 'type') return;

    const raw = (typeAnswer || '').trim().toLowerCase();
    const ok = checkPinyin(raw, cur.pinyin);
    if (!ok) {
      setTypeAnswer('');
      return;
    }

    const lastInPhase = idx + 1 >= setSize;

    if (lastInPhase) {
      // Finished typing for the last word in the set → move to the next set
      const nextSet = Math.min(setNo + 1, maxSetForLevel || 1);
      const wrapTo = maxSetForLevel && setNo >= maxSetForLevel ? 1 : nextSet;
      await supabase
        .from('user_prefs')
        .upsert(
          {
            user_id: me.id!,
            current_hsk_level: level,
            current_hsk_set: wrapTo,
          },
          { onConflict: 'user_id' },
        );
      window.location.href = '/learn';
    } else {
      // Next word in typing phase
      setIdx(idx + 1);
      setTypeAnswer('');
    }
  }

  function checkPinyin(input: string, target: string): boolean {
    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '')
        .toLowerCase();
    const a = norm(input).replace(/[1-5]/g, ''); // accept tone numbers
    const b = norm(target).replace(/\s+/g, '');
    return a === b;
  }

  if (booting) {
    return (
      <main>
        <h1 className="text-2xl font-semibold mb-2">Learn (guided)</h1>
        <div className="text-sm opacity-80">Preparing your set…</div>
      </main>
    );
  }

  if (!queue.length) {
    return (
      <main>
        <h1 className="text-2xl font-semibold mb-2">Learn (guided)</h1>
        <div className="text-sm opacity-80">
          No words available for HSK {level}. Try{' '}
          <Link href="/settings" className="underline">
            changing level
          </Link>{' '}
          or open{' '}
          <Link href="/review" className="underline">
            Review
          </Link>
          .
        </div>
      </main>
    );
  }

  const w = cur!;
  const plantedInThisSet = queue.reduce(
    (acc, item) => acc + (plantedIds.has(item.id) ? 1 : 0),
    0,
  );

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-2">Learn (guided)</h1>
      {me.email && (
        <div className="text-xs opacity-70 mb-1">Logged in as {me.email}</div>
      )}
      <div className="text-xs opacity-70 mb-1">
        HSK {level} · Set {setNo} · Today’s target: {target} new words
      </div>
      <div className="text-xs opacity-70 mb-1">
        Planted {plantedInThisSet} / {setSize} in this set
      </div>
      <div className="mb-2 text-xs opacity-70">
        Phase: {phase === 'mcq' ? 'MCQ (Step 1/2)' : 'Typing (Step 2/2)'} · Word{' '}
        {idx + 1} / {setSize}
      </div>

      <div className="card p-4">
        <div className="text-sm opacity-70 mb-2">HSK {w.hsk_level}</div>
        <div className="text-center mb-3">
          <div className="text-4xl">{w.hanzi}</div>
          <div className="text-sm opacity-70">{w.pinyin}</div>
        </div>

        {phase === 'mcq' ? (
          <>
            <div className="text-sm mb-2">Choose the meaning:</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {choices.map((c, i) => (
                <button
                  key={c + i}
                  onClick={() => handlePick(c)}
                  className={`mcq-btn${
                    picked === c && correct === false ? ' mcq-wrong' : ''
                  }${
                    picked === c && correct === true ? ' mcq-right' : ''
                  }`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 8,
                    padding: '8px 12px',
                    background: '#fff',
                  }}
                  disabled={busy}
                >
                  <span style={{ fontWeight: 600 }}>
                    {['A', 'B', 'C', 'D'][i] ?? '?'}
                  </span>
                  <span>·</span>
                  <span>{prettyMeaning(c)}</span>
                </button>
              ))}
            </div>
            {picked && correct === false && (
              <div className="mt-2 text-sm">
                Correct answer: “{prettyMeaning(w.meaning)}”.
              </div>
            )}
          </>
        ) : (
          <form onSubmit={submitTyping} className="mt-3">
            <div className="text-sm mb-2">
              Type the pinyin (tones optional or with numbers):
            </div>
            <input
              className="w-full border rounded px-3 py-2"
              placeholder="e.g., ai  /  ai3"
              value={typeAnswer}
              onChange={(e) => setTypeAnswer(e.target.value)}
              autoFocus
            />
            <div className="mt-3 flex gap-2">
              <button
                type="submit"
                className="px-3 py-1 border rounded bg-white"
                disabled={busy}
              >
                Check
              </button>
            </div>
          </form>
        )}
      </div>

      <style jsx global>{`
        .mcq-btn.mcq-wrong {
          outline: 2px solid #f87171;
          background: #fee2e2;
          border-color: #fca5a5;
        }
        .mcq-btn.mcq-right {
          outline: 2px solid #86efac;
          background: #dcfce7;
          border-color: #86efac;
        }
      `}</style>
    </main>
  );
}
