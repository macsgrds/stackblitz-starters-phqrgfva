'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase-browser';
import { hasMandarin, speakWait, warmTTS } from '../../lib/tts';
import { loadAudioPrefs } from '../../lib/prefs';

type Word = { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };

const DURATION_MS  = 60_000;
const MIN_QUEUE    = 40;
const BATCH_MAX    = 120;
const MAX_ERRORS   = 3;
const ADVANCE_DELAY_MS = 350; // SAME delay if muted

const WRONG_FLASH_MS   = 220;

function shuffle<T>(arr:T[]):T[] {
  const a = [...arr];
  for (let i=a.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function prettyMeaning(s: string){return s.replace(/\s*;\s*/g,' · ').replace(/\s*,\s*/g,' · ').trim();}
function normMeaning(s:string){return prettyMeaning(s).toLowerCase();}

export default function SpeedPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [mandarinOK, setMandarinOK] = useState(false);
  const [muteAll, setMuteAll] = useState(false);

  const [queue, setQueue] = useState<Word[]>([]);
  const [idx, setIdx] = useState(0);

  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string|null>(null);
  const [correct, setCorrect] = useState<boolean|null>(null);
  const [buttonsLocked, setButtonsLocked] = useState(false);

  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(DURATION_MS);
  const [score, setScore] = useState(0);
  const [wrongs, setWrongs] = useState(0);

  const [uiBest, setUiBest] = useState<number>(0);
  const [countdown, setCountdown] = useState<number>(0);
  const [showSummary, setShowSummary] = useState(false);
  const [lastScore, setLastScore] = useState(0);
  const [lastWrongs, setLastWrongs] = useState(0);

  const timerRef = useRef<number|undefined>(undefined);
  const scoreRef = useRef<number>(0);
  const wrongsRef = useRef<number>(0);
  const uiBestRef = useRef<number>(0);
  const countdownRef = useRef<number|undefined>(undefined);

  const cur = useMemo(()=> queue[idx] ?? null, [queue, idx]);
  const percent = Math.max(0, Math.min(100, (timeLeft / DURATION_MS) * 100));
  const seconds = (timeLeft/1000).toFixed(1);

  useEffect(()=>{ scoreRef.current = score; }, [score]);
  useEffect(()=>{ wrongsRef.current = wrongs; }, [wrongs]);
  useEffect(()=>{ uiBestRef.current = uiBest; }, [uiBest]);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      setMe({ id: auth.user.id, email: auth.user.email });

      setMuteAll(loadAudioPrefs().muteAll);

      let items: Word[] = [];
      const srs = await supabase
        .from('user_word_srs')
        .select('word_id')
        .eq('user_id', auth.user.id)
        .limit(BATCH_MAX);
      const plantedIds = (srs.data ?? []).map(r => r.word_id);

      if (plantedIds.length) {
        const ws = await supabase
          .from('words')
          .select('id,hanzi,pinyin,meaning,hsk_level')
          .in('id', plantedIds)
          .limit(BATCH_MAX);
        items = ws.data ?? [];
      }
      if (items.length < MIN_QUEUE) {
        const need = MIN_QUEUE - items.length;
        const topUp = await supabase
          .from('words')
          .select('id,hanzi,pinyin,meaning,hsk_level')
          .order('hsk_level', { ascending: true })
          .order('id', { ascending: true })
          .limit(need);
        const have = new Set(items.map(w => w.id));
        const extra = (topUp.data ?? []).filter(w => !have.has(w.id));
        items = [...items, ...extra];
      }
      if (items.length) {
        items = shuffle(items);
        setQueue(items);
        primeMCQ(items[0], items);
      }

      const bestRow = await supabase
        .from('user_speed_stats')
        .select('best_in_60s')
        .eq('user_id', auth.user.id)
        .maybeSingle();
      const initialBest = (!bestRow.error && bestRow.data?.best_in_60s) ? bestRow.data.best_in_60s : 0;
      setUiBest(initialBest);

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        hasMandarin().then(setMandarinOK).catch(()=>setMandarinOK(false));
      }
    })();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (countdownRef.current) window.clearInterval(countdownRef.current);
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (countdown > 0 || !running || !cur || buttonsLocked) return;
      const k = e.key.toLowerCase();
      const map: Record<string, number> = { a:0, b:1, c:2, d:3 };
      if (k in map && choices[map[k]] !== undefined) {
        e.preventDefault();
        pick(choices[map[k]]);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (mandarinOK && !muteAll) speakWait(cur.hanzi, 0);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [countdown, running, cur, choices, mandarinOK, buttonsLocked, muteAll]);

  function primeMCQ(w: Word | null, fromQueue: Word[] = queue) {
    setPicked(null); setCorrect(null); setButtonsLocked(false);
    if (!w) { setChoices([]); return; }
    const pool = (fromQueue.length ? fromQueue : []).filter(x => x.id !== w.id);
    const distractors = shuffle(pool).slice(0, 3).map(x => x.meaning);
    const opts = shuffle([w.meaning, ...distractors]);
    setChoices(opts);
  }

  async function startCountdown() {
    if (!queue.length) return;
    setShowSummary(false);
    setScore(0);
    setWrongs(0);
    setIdx(0);
    primeMCQ(queue[0], queue);
    setTimeLeft(DURATION_MS);

    setCountdown(3);

    if (mandarinOK && !muteAll) {
      try { await warmTTS(); } catch {}
    }

    let c = 3;
    countdownRef.current = window.setInterval(() => {
      c -= 1;
      if (c <= 0) {
        window.clearInterval(countdownRef.current);
        countdownRef.current = undefined;
        setCountdown(0);
        startRound();
      } else {
        setCountdown(c);
      }
    }, 1000);
  }

  function startRound() {
    setRunning(true);
    const startTs = Date.now();
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTs;
      const left = Math.max(0, DURATION_MS - elapsed);
      setTimeLeft(left);
      if (left <= 0) stopRound();
    }, 100);
  }

  function clearTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = undefined;
    }
  }

  function stopRound() {
    clearTimer();
    setRunning(false);

    setLastScore(scoreRef.current);
    setLastWrongs(wrongsRef.current);

    const newBest = Math.max(uiBestRef.current, scoreRef.current);
    setUiBest(newBest);
    uiBestRef.current = newBest;

    setShowSummary(true);
    void persistBest(scoreRef.current);
  }

  async function persistBest(newScore:number) {
    if (!me.id || newScore <= 0) return;

    const rpc = await supabase.rpc('set_speed_best', { p_user_id: me.id, p_score: newScore });
    if (rpc.error) {
      await supabase
        .from('user_speed_stats')
        .upsert({ user_id: me.id, best_correct: newScore, best_in_60s: newScore }, { onConflict: 'user_id' })
        .select('best_in_60s')
        .maybeSingle();
    }
    const ref = await supabase
      .from('user_speed_stats')
      .select('best_in_60s')
      .eq('user_id', me.id)
      .maybeSingle();
    if (!ref.error && typeof ref.data?.best_in_60s === 'number') {
      setUiBest(prev => Math.max(prev, ref.data.best_in_60s, newScore));
      uiBestRef.current = Math.max(uiBestRef.current, ref.data.best_in_60s, newScore);
    }
  }

  function advance() {
    const next = (idx + 1) % (queue.length || 1);
    setIdx(next);
    primeMCQ(queue[next], queue);
  }

  async function pick(option:string) {
    if (countdown > 0 || !cur || buttonsLocked) return;
    setButtonsLocked(true);

    const ok = normMeaning(option) === normMeaning(cur.meaning);
    setPicked(option);
    setCorrect(ok);

    if (ok) {
      setScore(s => s + 1);

      if (!muteAll && mandarinOK) {
        try { await speakWait(cur.hanzi, 0); } catch {}
      } else {
        await new Promise(r => setTimeout(r, ADVANCE_DELAY_MS));
      }

      if (running) advance();
      setButtonsLocked(false);
    } else {
      const nextWrongs = wrongsRef.current + 1;
      setWrongs(nextWrongs);
      setTimeout(() => {
        if (!running) return;
        if (nextWrongs >= MAX_ERRORS) {
          stopRound();
        } else {
          advance();
          setButtonsLocked(false);
        }
      }, WRONG_FLASH_MS);
    }
  }

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-2">Speed</h1>
      {me.email && <div className="text-xs opacity-70 mb-2">Logged in as {me.email}</div>}

      <div className="mb-3 text-sm opacity-80">
        60-second round. Correct = +1. Every wrong answer advances. Run stops after {MAX_ERRORS} errors.
      </div>

      <div style={{display:'flex', alignItems:'center', gap:16, marginBottom:12}}>
        <div style={{minWidth:90, textAlign:'center', fontVariantNumeric:'tabular-nums'}}>
          <div style={{fontSize:28, lineHeight:1}}>{(timeLeft/1000).toFixed(1)}s</div>
          <div style={{fontSize:12, opacity:0.7}}>Time</div>
        </div>
        <div style={{flex:1}}>
          <div style={{height:12, background:'#e5e7eb', borderRadius:8, boxShadow:'inset 0 0 0 1px #cbd5e1'}}>
            <div style={{
              height:12, width:`${Math.max(0, Math.min(100, (timeLeft/DURATION_MS)*100))}%`, background:'#10b981',
              borderRadius:8, transition:'width 100ms linear'
            }}/>
          </div>
        </div>
        <div style={{minWidth:90, textAlign:'center'}}>
          <div style={{fontSize:28, lineHeight:1}}>{score}</div>
          <div style={{fontSize:12, opacity:0.7}}>Score</div>
        </div>
        <div style={{minWidth:90, textAlign:'center'}}>
          <div style={{fontSize:28, lineHeight:1}}>{wrongs}</div>
          <div style={{fontSize:12, opacity:0.7}}>Errors</div>
        </div>
      </div>

      <div className="mb-4 text-sm">
        Best score: <span className="font-semibold">{uiBest}</span>
      </div>

      {!running ? (
        <div className="mb-4 flex gap-3">
          <button onClick={startCountdown} className="px-3 py-1 border rounded bg-white">Start</button>
          <a href="/settings" className="px-3 py-1 border rounded bg-white">Audio settings</a>
        </div>
      ) : (
        <div className="mb-4">
          <button onClick={()=>stopRound()} className="px-3 py-1 border rounded bg-white">Stop</button>
        </div>
      )}

      {queue.length === 0 && (
        <div className="text-sm">
          No words available yet. Learn first at <a href="/learn" className="underline">/learn</a>.
        </div>
      )}

      {running && cur && (
        <div className="card p-4">
          <div className="flex justify-between mb-2 text-sm opacity-70">
            <div>HSK {cur.hsk_level}</div>
          </div>

          <div className="text-center mb-3">
            <div className="text-4xl">{cur.hanzi}</div>
            <div className="text-sm opacity-70">{cur.pinyin}</div>

            {!muteAll && mandarinOK && (
              <div className="mt-2 inline-flex items-center gap-2">
                <button onClick={()=>speakWait(cur.hanzi,0)} className="px-2 py-1 border rounded" aria-label="Play voice A">🔊 A</button>
                <button onClick={()=>speakWait(cur.hanzi,1)} className="px-2 py-1 border rounded" aria-label="Play voice B">🔊 B</button>
                <button onClick={()=>speakWait(cur.hanzi,2)} className="px-2 py-1 border rounded" aria-label="Play voice C">🔊 C</button>
              </div>
            )}
          </div>

          <div className="text-sm mb-2">Choose the meaning:</div>
          <div style={{display:'flex', flexWrap:'wrap', gap:'12px'}}>
            {choices.map((c, i) => {
              const pickedThis = picked === c;
              const wrong = pickedThis && correct === false;
              const right = pickedThis && correct === true;
              return (
                <button
                  key={c + i}
                  onClick={() => pick(c)}
                  disabled={buttonsLocked || countdown > 0}
                  className={`mcq-btn${wrong ? ' mcq-wrong' : ''}${right ? ' mcq-right' : ''}`}
                  style={{
                    display:'inline-flex',
                    alignItems:'center',
                    gap:'8px',
                    border:'1px solid #cbd5e1',
                    borderRadius:8,
                    padding:'8px 12px',
                    background:'#fff',
                    lineHeight:1.5,
                    cursor: (buttonsLocked || countdown > 0) ? 'default' : 'pointer'
                  }}
                >
                  <span style={{fontWeight:600}}>{['A','B','C','D'][i] ?? '?'}</span>
                  <span>·</span>
                  <span style={{whiteSpace:'pre-wrap', wordBreak:'break-word'}}>{prettyMeaning(c)}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs opacity-60 mt-3">Tip: A/B/C/D keys, Space for audio.</div>

          <style jsx global>{`
            .mcq-btn.mcq-wrong {
              outline: 2px solid #f87171;
              animation: _localShake 0.42s ease-in-out both;
              background: #fee2e2;
              border-color: #fca5a5;
            }
            .mcq-btn.mcq-right {
              outline: 2px solid #86efac;
              background: #dcfce7;
              border-color: #86efac;
            }
            @keyframes _localShake {
              8%,  92% { transform: translateX(-2px) }
              16%, 84% { transform: translateX( 3px) }
              24%, 76% { transform: translateX(-6px) }
              32%, 68% { transform: translateX( 6px) }
              40%, 60% { transform: translateX(-5px) }
              48%, 52% { transform: translateX( 5px) }
            }
          `}</style>
        </div>
      )}

      {/* 3-2-1 overlay */}
      {countdown > 0 && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center" style={{background:'rgba(0,0,0,0.45)'}}>
          <div className="bg-white rounded-2xl shadow-xl w-[min(92vw,360px)] h-[220px] flex items-center justify-center">
            <div style={{ fontSize: countdown === 1 ? 72 : countdown === 2 ? 76 : 80, fontWeight: 700 }}>
              {countdown}
            </div>
          </div>
        </div>
      )}

      {/* End-of-round summary */}
      {showSummary && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center" style={{background:'rgba(0,0,0,0.45)'}}>
          <div className="bg-white rounded-2xl shadow-xl p-6 w-[min(92vw,520px)] relative">
            <div className="text-xl font-semibold mb-2">Round summary</div>
            <div className="text-sm opacity-80 mb-4">60 seconds • max {MAX_ERRORS} errors</div>

            <div className="grid grid-cols-2 gap-12 mb-6">
              <div>
                <div className="text-4xl font-semibold">{lastScore}</div>
                <div className="text-sm opacity-70">Score</div>
              </div>
              <div>
                <div className="text-4xl font-semibold">{uiBest}</div>
                <div className="text-sm opacity-70">Best</div>
              </div>
              <div>
                <div className="text-4xl font-semibold">{lastWrongs}</div>
                <div className="text-sm opacity-70">Errors</div>
              </div>
            </div>

            <div className="flex gap-8">
              <button onClick={startCountdown} className="px-3 py-2 border rounded bg-white">Play again</button>
              <a href="/review" className="px-3 py-2 border rounded bg-white">Go to Review</a>
              <a href="/learn" className="px-3 py-2 border rounded bg-white">Go to Learn</a>
            </div>

            <button onClick={()=>setShowSummary(false)} className="absolute top-3 right-3 text-xl leading-none px-2" aria-label="Close summary">×</button>
          </div>
        </div>
      )}
    </main>
  );
}
