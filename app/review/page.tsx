'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase-browser';
import { hasMandarin, speakWait } from '../../lib/tts';
import { loadAudioPrefs } from '../../lib/prefs';

type Card = { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };

const ADVANCE_DELAY_MS = 350;

function prettyMeaning(s: string){return s.replace(/\s*;\s*/g,' · ').replace(/\s*,\s*/g,' · ').trim();}
function normMeaning(s:string){return prettyMeaning(s).toLowerCase();}

export default function ReviewPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [mandarinOK, setMandarinOK] = useState(false);
  const [muteAll, setMuteAll] = useState(false);

  const [cards, setCards] = useState<Card[]>([]);
  const [idx, setIdx] = useState(0);
  const [choices, setChoices] = useState<string[]>([]);
  const [picked, setPicked] = useState<string|null>(null);
  const [correct, setCorrect] = useState<boolean|null>(null);
  const [typingMode, setTypingMode] = useState(false);
  const [typeAnswer, setTypeAnswer] = useState('');

  const cur = useMemo(()=> cards[idx] ?? null, [cards, idx]);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      setMe({ id: auth.user.id, email: auth.user.email });
      setMuteAll(loadAudioPrefs().muteAll);

      const due = await supabase.rpc('get_due_cards', { p_user_id: auth.user.id }).select('*');
      setCards(due.data ?? []);

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        hasMandarin().then(setMandarinOK).catch(()=>setMandarinOK(false));
      }
    })();
  }, []);

  useEffect(() => {
    if (!cur) return;
    const pool = (cards.length ? cards : []).filter(x => x.id !== cur.id);
    const distractors = pool.slice(0, 3).map(x => x.meaning);
    const opts = shuffle([cur.meaning, ...distractors]);
    setChoices(opts);
    setPicked(null);
    setCorrect(null);
    setTypingMode(false);
    setTypeAnswer('');
  }, [idx, cards]); // eslint-disable-line

  function shuffle<T>(arr:T[]):T[] {
    const a = [...arr];
    for (let i=a.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  async function markResult(ok:boolean) {
    if (!me.id || !cur) return;
    await supabase.rpc('apply_review_result', { p_user_id: me.id, p_word_id: cur.id, p_correct: ok });
  }

  async function pick(option:string) {
    if (!cur) return;
    const ok = normMeaning(option) === normMeaning(cur.meaning);
    setPicked(option);
    setCorrect(ok);

    if (ok) {
      if (!muteAll && mandarinOK) {
        try { await speakWait(cur.hanzi, 0); } catch {}
      } else {
        await new Promise(r => setTimeout(r, ADVANCE_DELAY_MS));
      }
      setTypingMode(true);
    }
  }

  async function submitTyping(e:React.FormEvent) {
    e.preventDefault();
    if (!cur) return;
    const raw = (typeAnswer || '').trim().toLowerCase();
    const ok = checkPinyin(raw, cur.pinyin);
    await markResult(ok);
    if (!ok) { setTypeAnswer(''); return; }
    setIdx(idx + 1);
  }

  function checkPinyin(input:string, target:string):boolean {
    const norm = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'').toLowerCase();
    const a = norm(input).replace(/[1-5]/g,'');
    const b = norm(target);
    return a === b.replace(/\s+/g,'');
  }

  if (!cards.length) {
    return (
      <main>
        <h1 className="text-2xl font-semibold mb-2">Review</h1>
        <div>No due cards. 🎉</div>
        <div className="mt-2 text-sm">
          Tip: learn or pick preferred mems to populate reviews. Try <Link href="/learn" className="underline">/learn</Link>.
        </div>
      </main>
    );
  }

  const w = cur!;

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-2">Review</h1>
      {me.email && <div className="text-xs opacity-70 mb-2">Logged in as {me.email}</div>}
      <div className="text-xs opacity-70 mb-4">Card {idx+1} / {cards.length}</div>

      <div className="card p-4">
        <div className="text-sm opacity-70 mb-2">HSK {w.hsk_level}</div>
        <div className="text-center mb-3">
          <div className="text-4xl">{w.hanzi}</div>
          <div className="text-sm opacity-70">{w.pinyin}</div>
        </div>

        {!typingMode ? (
          <>
            <div className="text-sm mb-2">Choose the meaning:</div>
            <div style={{display:'flex', flexWrap:'wrap', gap:'12px'}}>
              {choices.map((c,i)=>(
                <button
                  key={c+i}
                  onClick={()=>pick(c)}
                  className={`mcq-btn${picked===c && correct===false ? ' mcq-wrong':''}${picked===c && correct===true ? ' mcq-right':''}`}
                  style={{
                    display:'inline-flex', alignItems:'center', gap:'8px',
                    border:'1px solid #cbd5e1', borderRadius:8, padding:'8px 12px', background:'#fff'
                  }}
                >
                  <span style={{fontWeight:600}}>{['A','B','C','D'][i]??'?'}</span>
                  <span>·</span>
                  <span>{prettyMeaning(c)}</span>
                </button>
              ))}
            </div>
            {picked && correct === false && (
              <div className="mt-2 text-sm">Correct answer: “{prettyMeaning(w.meaning)}”.</div>
            )}
          </>
        ) : (
          <form onSubmit={submitTyping} className="mt-3">
            <div className="text-sm mb-2">Type the pinyin (tones optional or with numbers):</div>
            <input
              className="w-full border rounded px-3 py-2"
              placeholder="e.g., ai  /  ai3"
              value={typeAnswer}
              onChange={e=>setTypeAnswer(e.target.value)}
              autoFocus
            />
            <div className="mt-3 flex gap-2">
              <button type="submit" className="px-3 py-1 border rounded bg-white">Check</button>
              <button type="button" onClick={()=>setTypingMode(false)} className="px-3 py-1 border rounded bg-white">Back</button>
            </div>
          </form>
        )}
      </div>

      <style jsx global>{`
        .mcq-btn.mcq-wrong { outline:2px solid #f87171; background:#fee2e2; border-color:#fca5a5; }
        .mcq-btn.mcq-right { outline:2px solid #86efac; background:#dcfce7; border-color:#86efac; }
      `}</style>
    </main>
  );
}
