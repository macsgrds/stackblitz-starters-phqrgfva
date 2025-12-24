// === LEARN_PAGE_V2_WORKING_2025_12_16 ===
// TWO_PHASE_INTERLEAVING_WITH_RADICALS_V2 + MEMRISE_MEM_PICK_V1
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase-browser';
import { hasMandarin, speakWait } from '../../lib/tts';
import { loadAudioPrefs } from '../../lib/prefs';
import WordInfoModal from '../../components/WordInfoModal';
import {
  CHAR_COMPONENTS,
  LEVEL_COMPONENTS,
  RADICAL_INFO,
  RadicalId,
} from '../../lib/hsk-components';

type Word = {
  id: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  english_meaning?: string | null;
  hsk_level: number;
};


// === MEMRISE_MEM_PICK_V1_START ===
type PickedMeme = {
  id: number;
  image_url: string | null;
  caption: string | null;
  vote_count: number | null;
  starter: boolean | null;
  created_at: string;
  hidden?: boolean | null;
};

function isVisibleMeme(m: any) {
  return m && (m.hidden == null || m.hidden === false);
}

/**
 * Priority order (Memrise-like):
 * 1) User preferred meme (if exists)
 * 2) Highest-voted visible meme (tie -> newest)
 * 3) Starter meme
 * 4) null (UI shows placeholder)
 */
function pickBestMeme(args: {
  preferredMemeId: number | null;
  memes: any[];
}): PickedMeme | null {
  const { preferredMemeId, memes } = args;
  const visible = (memes || []).filter(isVisibleMeme);
  if (!visible.length) return null;

  if (preferredMemeId != null) {
    const pref = visible.find((m) => m.id === preferredMemeId);
    if (pref) return pref;
  }

  const byVotes = [...visible].sort((a, b) => {
    const va = a.vote_count ?? 0;
    const vb = b.vote_count ?? 0;
    if (vb !== va) return vb - va;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  if (byVotes[0]) return byVotes[0];

  const starter = visible.find((m) => !!m.starter);
  return starter ?? null;
}
// === MEMRISE_MEM_PICK_V1_END ===

const ADVANCE_DELAY_MS = 350; // same delay even when muted

function prettyMeaning(s: string) {
  return (s || '')
    .replace(/\s*;\s*/g, ' · ')
    .replace(/\s*,\s*/g, ' · ')
    .trim();
}

function normMeaning(s: string) {
  return prettyMeaning(s).toLowerCase();
}

function checkPinyin(input: string, target: string): boolean {
  const norm = (s: string) =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '')
      .toLowerCase();

  const a = norm(input).replace(/[1-5]/g, ''); // accept tone numbers
  const b = norm(target).replace(/\s+/g, '');
  return a === b;
}

function wordGloss(w: Word) {
  return prettyMeaning((w.english_meaning ?? w.meaning) || '');
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function LearnPage() {
  const [showInfo, setShowInfo] = useState(false);

  const [me, setMe] = useState<{ id: string | null; email: string | null }>({
    id: null,
    email: null,
  });

  const [needsLogin, setNeedsLogin] = useState(false);
  const [mandarinOK, setMandarinOK] = useState(false);
  const [muteAll, setMuteAll] = useState(false);

  const [target, setTarget] = useState(10);
  const [level, setLevel] = useState(1);
  const [setNo, setSetNo] = useState(1);

  const [queue, setQueue] = useState<Word[]>([]);
  const [phase, setPhase] = useState<'mcq' | 'type'>('mcq');
  const [idx, setIdx] = useState(0);

  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);

  const [typeAnswer, setTypeAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  const [plantedIds, setPlantedIds] = useState<Set<number>>(new Set());
  const [maxSetForLevel, setMaxSetForLevel] = useState<number>(1);
  const [seenRadicals, setSeenRadicals] = useState<Set<RadicalId>>(new Set());

  const [booting, setBooting] = useState(true);

  // === MEMRISE_MEM_STATE_V1_START ===
  const [pickedMeme, setPickedMeme] = useState<PickedMeme | null>(null);
  const [memeLoading, setMemeLoading] = useState(false);
  // === MEMRISE_MEM_STATE_V1_END ===

  const setSize = queue.length;
  const cur = queue[idx] ?? null;

  // ---------- BOOT + LOAD SESSION ----------
  useEffect(() => {
    (async () => {
      setBooting(true);

      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) {
        setNeedsLogin(true);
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

      // How many "sets/pages" exist for this level (using words table + target as page size)
const countRes = await supabase
.from('words')
.select('id', { count: 'exact', head: true })
.eq('hsk_level', prefLevel);

const totalForLevel = countRes.count ?? 0;
const maxSetLocal = Math.max(1, Math.ceil(totalForLevel / prefTarget));
setMaxSetForLevel(maxSetLocal);

      

const wordsFor = async (lvl: number, pageNum: number, pageSize: number) => {
  const from = (pageNum - 1) * pageSize;
  const to = from + pageSize - 1;

  return await supabase
    .from('words')
    .select('id,hanzi,pinyin,meaning,hsk_level')
    .eq('hsk_level', lvl)
    .order('id', { ascending: true })
    .range(from, to);
};



// Load saved set; if empty or out of range, pick a valid one
let setToUse = prefSet;

// clamp prefSet to [1, maxSetLocal]
if (setToUse < 1) setToUse = 1;
if (setToUse > maxSetLocal) setToUse = maxSetLocal;

// page load uses words table paging
let load = await wordsFor(prefLevel, setToUse, prefTarget);

// If empty (e.g., gaps), find the first non-empty page
if (!load.error && (load.data ?? []).length === 0) {
  let found = 0;

  for (let s = 1; s <= maxSetLocal; s++) {
    const tryLoad = await wordsFor(prefLevel, s, prefTarget);
    if (!tryLoad.error && (tryLoad.data ?? []).length > 0) {
      setToUse = s;
      load = tryLoad;
      found = s;
      break;
    }
  }

  if (found) {
    await supabase.from('user_prefs').upsert(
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
setQueue(full);

      // Reset session state for this new set
      setPhase('mcq');
      setIdx(0);
      setSeenRadicals(new Set());

      // Planted progress + auto-plant missing
      const ids = full.map((w) => w.id);
      let plantedSet = new Set<number>();

      if (ids.length) {
        const planted = await supabase
          .from('user_word_srs')
          .select('word_id')
          .eq('user_id', auth.user.id)
          .in('word_id', ids);

        if (!planted.error && planted.data) {
          plantedSet = new Set(planted.data.map((r) => r.word_id as number));
          setPlantedIds(plantedSet);
        }
      }

      if (limited.length) {
        const missing = limited.filter((w) => !plantedSet.has(w.id));
        if (missing.length) {
          const rows = missing.map((w) => ({
            user_id: auth.user!.id,
            word_id: w.id,
            stage: 0,
            last_reviewed_at: null,
            next_review_at: null,
          }));

          await supabase.from('user_word_srs').upsert(rows, {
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

  // ---------- MEM (load for current word) ----------
  useEffect(() => {
    (async () => {
      if (!me.id || !cur?.id) {
        setPickedMeme(null);
        return;
      }

      setMemeLoading(true);
      try {
        const prefRes = await supabase
          .from('user_word_prefs')
          .select('meme_id')
          .eq('user_id', me.id)
          .eq('word_id', cur.id)
          .maybeSingle();

        const preferredMemeId = prefRes?.data?.meme_id ?? null;

        const memesRes = await supabase
          .from('memes_with_author')
          .select('id,image_url,caption,vote_count,created_at,hidden,starter')
          .eq('word_id', cur.id)
          .or('hidden.is.null,hidden.eq.false')
          .order('vote_count', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(50);

        const memes = memesRes.data ?? [];
        const best = pickBestMeme({ preferredMemeId, memes });
        setPickedMeme(best);
      } finally {
        setMemeLoading(false);
      }
    })();
  }, [me.id, cur?.id]);

  // ---------- CURRENT WORD + RADICALS ----------
  const w = cur!;
  const progressPct = setSize ? ((idx + 1) / setSize) * 100 : 0;

  const allComponents = w
    ? w.hanzi.split('').flatMap((c) => CHAR_COMPONENTS[c] || [])
    : [];
  const lvlRadicals = LEVEL_COMPONENTS[level] || [];
  const match = allComponents.find(
    (r) =>
      lvlRadicals.includes(r as RadicalId) && !seenRadicals.has(r as RadicalId),
  );
  const pendingRadical: RadicalId | null = match ? (match as RadicalId) : null;
  const isRadicalStep = phase === 'mcq' && pendingRadical !== null;

  const plantedInThisSet = queue.reduce(
    (acc, item) => acc + (plantedIds.has(item.id) ? 1 : 0),
    0,
  );

  // ---------- BUILD MCQ OPTIONS ----------
  useEffect(() => {
    if (phase !== 'mcq') return;
    if (!setSize) return;

    if (pendingRadical) {
      const info = RADICAL_INFO[pendingRadical];
      const correctLabel = info?.label ?? pendingRadical;

      const lvlList = LEVEL_COMPONENTS[level] || [];
      const others = lvlList.filter((r) => r !== pendingRadical);
      const distractors = shuffle(others)
        .slice(0, 3)
        .map((rid) => RADICAL_INFO[rid]?.label ?? rid);

      const opts = shuffle([correctLabel, ...distractors]);

      setChoices(opts);
      setPicked(null);
      setCorrect(null);
      setTypeAnswer('');
      return;
    }

    if (!cur) return;
    const pool = queue.slice(0, setSize).filter((x) => x.id !== cur.id);
    const distractors = shuffle(pool)
      .slice(0, 3)
      .map((x) => wordGloss(x));
    const opts = shuffle([wordGloss(cur), ...distractors]);

    setChoices(opts);
    setPicked(null);
    setCorrect(null);
    setTypeAnswer('');
  }, [queue, setSize, idx, phase, cur?.id, level, pendingRadical]);

  // ---------- HANDLE MCQ PICK ----------
  async function handlePick(option: string) {
    if (busy || phase !== 'mcq') return;
    if (!cur && !pendingRadical) return;

    setBusy(true);

    if (pendingRadical) {
      const info = RADICAL_INFO[pendingRadical];
      const correctLabel = info?.label ?? pendingRadical;
      const ok = option === correctLabel;

      setPicked(option);
      setCorrect(ok);

      const finish = () => {
        const next = new Set(seenRadicals);
        next.add(pendingRadical);
        setSeenRadicals(next);
        setPicked(null);
        setCorrect(null);
        setBusy(false);
      };

      if (ok) finish();
      else setTimeout(finish, 250);

      return;
    }

    const wLocal = cur!;
    const ok = normMeaning(option) === normMeaning(wordGloss(wLocal));

    setPicked(option);
    setCorrect(ok);

    const advance = () => {
      const lastInPhase = idx + 1 >= setSize;
      if (lastInPhase) {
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
          await speakWait(wLocal.hanzi, 0);
        } catch {
          // ignore
        }
      } else {
        await new Promise((r) => setTimeout(r, ADVANCE_DELAY_MS));
      }
      advance();
    } else {
      setTimeout(advance, 250);
    }
  }

  // ---------- KEYBOARD SHORTCUTS (MCQ) ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!choices.length || busy) return;
      if (phase !== 'mcq') return;

      let index = -1;

      if (e.key >= '1' && e.key <= '4') {
        index = parseInt(e.key, 10) - 1;
      } else {
        const k = (e.key || '').toLowerCase();
        if (k === 'a') index = 0;
        else if (k === 'b') index = 1;
        else if (k === 'c') index = 2;
        else if (k === 'd') index = 3;
      }

      if (index >= 0 && index < choices.length) {
        e.preventDefault();
        handlePick(choices[index]);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, phase, busy]);

  // ---------- TYPING SUBMIT ----------
  async function submitTyping(e: React.FormEvent) {
    e.preventDefault();
    if (!cur || !me.id || busy || phase !== 'type') return;

    const raw = (typeAnswer || '').trim().toLowerCase();
    const ok = checkPinyin(raw, cur.pinyin);

    if (!ok) {
      setTypeAnswer('');
      return;
    }

    if (!muteAll && mandarinOK) {
      try {
        await speakWait(cur.hanzi, 0);
      } catch {
        // ignore
      }
    }

    const lastInPhase = idx + 1 >= setSize;

    if (lastInPhase) {
      const nextSet = Math.min(setNo + 1, maxSetForLevel || 1);
      const wrapTo = maxSetForLevel && setNo >= maxSetForLevel ? 1 : nextSet;

      await supabase.from('user_prefs').upsert(
        {
          user_id: me.id!,
          current_hsk_level: level,
          current_hsk_set: wrapTo,
        },
        { onConflict: 'user_id' },
      );

      window.location.href = '/learn';
    } else {
      setIdx(idx + 1);
      setTypeAnswer('');
    }
  }

  // ---------- EARLY RETURNS ----------
  if (booting) {
    return (
      <main>
        <h1 className="text-2xl font-semibold mb-2">Learn (guided)</h1>
        <div className="text-sm opacity-80">Preparing your set…</div>
      </main>
    );
  }

  if (needsLogin) {
    return (
      <main>
        <h1 className="text-2xl font-semibold mb-2">Learn (guided)</h1>
        <div className="text-sm opacity-80 mb-2">
          You need to be logged in to use Learn (guided).
        </div>
        <div className="text-sm">
          Please{' '}
          <Link href="/login" className="underline">
            log in
          </Link>{' '}
          and then come back here.
        </div>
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

  // ---------- MAIN RENDER ----------
  return (
    <main>
      <WordInfoModal
        open={showInfo}
        onClose={() => setShowInfo(false)}
        word={{
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          meaning: wordGloss(w),
          hsk_level: w.hsk_level,
          components: allComponents,
        }}
      />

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

      <div className="mb-2 text-sm font-semibold">
        Phase: {phase === 'mcq' ? 'MCQ (Step 1/2)' : 'Typing (Step 2/2)'} · Word{' '}
        {idx + 1} / {setSize}
      </div>

      {/* Progress bar */}
      <div className="w-full h-3 bg-slate-200 rounded-full mb-4 border border-slate-400">
        <div
          className="h-full bg-sky-500 rounded-full"
          style={{
            width: `${progressPct}%`,
            minWidth: progressPct > 0 ? '6px' : '0',
          }}
        />
      </div>

      {/* Radical MCQ card (when active) */}
      {isRadicalStep && pendingRadical && (
        <div className="card p-4 mb-4">
          <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">
            New radical component
          </div>

          <div className="text-center mb-3">
            <div className="text-4xl mb-1">{pendingRadical}</div>
            <div className="text-xs text-slate-600">
              {RADICAL_INFO[pendingRadical]?.hint}
            </div>
          </div>

          <div className="text-sm mb-2">
            What does this radical usually suggest?
          </div>

          <div className="text-xs opacity-70 mb-2">
            Tip: you can also press 1–4 or A–D on your keyboard.
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            {choices.map((c, i) => (
              <button
                key={c + i}
                onClick={() => handlePick(c)}
                className={`mcq-btn${
                  picked === c && correct === false ? ' mcq-wrong' : ''
                }${picked === c && correct === true ? ' mcq-right' : ''}`}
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
                <span>{c}</span>
              </button>
            ))}
          </div>

          {picked && correct === false && (
            <div className="mt-2 text-sm">
              Correct answer:{' '}
              {RADICAL_INFO[pendingRadical]?.label ?? pendingRadical}.
            </div>
          )}
        </div>
      )}

      {/* Main word card */}
      <div className="card p-4">
        <div className="text-sm opacity-70 mb-2">HSK {w.hsk_level}</div>

        <div className="text-center mb-3">
          <div className="flex justify-center items-center gap-2">
            <div className="text-4xl">{w.hanzi}</div>
            <button
              onClick={() => setShowInfo(true)}
              style={{
                fontSize: '18px',
                opacity: 0.7,
                border: '1px solid #ccc',
                borderRadius: '50%',
                width: '26px',
                height: '26px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'white',
              }}
              title="Show details"
            >
              i
            </button>
          </div>
          <div className="text-sm opacity-70">{w.pinyin}</div>

          {/* === MEMRISE_MEM_RENDER_V1 === */}
          <div className="mt-3">
            {memeLoading ? (
              <div className="text-xs opacity-60">Loading mem…</div>
            ) : pickedMeme?.image_url ? (
              <div className="border rounded bg-white overflow-hidden">
                <img
                  src={pickedMeme.image_url}
                  alt={pickedMeme.caption || 'mem'}
                  className="w-full max-h-[260px] object-cover"
                />
                {pickedMeme.caption && (
                  <div className="p-2 text-xs opacity-80">{pickedMeme.caption}</div>
                )}
              </div>
            ) : (
              <div className="border rounded p-3 bg-slate-50 text-xs opacity-70">
                No mem yet — create one in Study → “Create meme”.
              </div>
            )}
          </div>
        </div>

        {phase === 'mcq' && !isRadicalStep ? (
          <>
            <div className="text-sm mb-2">Choose the meaning:</div>
            <div className="text-xs opacity-70 mb-2">
              Tip: you can also press 1–4 or A–D on your keyboard.
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {choices.map((c, i) => (
                <button
                  key={c + i}
                  onClick={() => handlePick(c)}
                  className={`mcq-btn${
                    picked === c && correct === false ? ' mcq-wrong' : ''
                  }${picked === c && correct === true ? ' mcq-right' : ''}`}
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
              <div className="mt-2 text-sm">Correct answer: “{wordGloss(w)}”.</div>
            )}
          </>
        ) : null}

        {phase === 'type' && (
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
