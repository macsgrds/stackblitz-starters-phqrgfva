// components/TtsTriple.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';

type Props = {
  text: string;               // hanzi to speak
  lang?: string;              // fallback lang (default zh-CN)
  rate?: number;              // 0.1–10
  pitch?: number;             // 0–2
  className?: string;         // wrapper class
};

type VSel = { label: string; voice: SpeechSynthesisVoice | null };

const isZh = (v: SpeechSynthesisVoice) => {
  const L = (v.lang || '').toLowerCase();
  const N = (v.name || '').toLowerCase();
  return L.includes('zh') || L.includes('cmn') || L.includes('yue') || N.includes('chinese');
};

const looksMale = (v: SpeechSynthesisVoice) => {
  const n = (v.name || '').toLowerCase();
  // Heuristics for common engines
  return /male|yunjian|yunxi|xiaoyi male|guy|男/.test(n);
};

const looksFemale = (v: SpeechSynthesisVoice) => {
  const n = (v.name || '').toLowerCase();
  return /female|xiaoxiao|xiaoyi|girl|女/.test(n);
};

export default function TtsTriple({
  text,
  lang = 'zh-CN',
  rate = 1,
  pitch = 1,
  className = 'flex items-center gap-1'
}: Props) {
  const [supported, setSupported] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.onvoiceschanged = load;
    setSupported(true);
    return () => { synth.onvoiceschanged = null as any; };
  }, []);

  const picks = useMemo(() => {
    if (!voices.length) return [] as VSel[];

    const zhVoices = voices.filter(isZh);
    const nonZh = voices.filter(v => !isZh(v));

    // Try to assemble: A (any zh), B (male zh if possible), C (different zh variant or fallback)
    let A: SpeechSynthesisVoice | null = zhVoices[0] ?? null;

    let B: SpeechSynthesisVoice | null =
      zhVoices.find(looksMale && ((v) => looksMale(v))) ||
      zhVoices.find(v => v !== A) ||
      null;

    let C: SpeechSynthesisVoice | null =
      zhVoices.find(v => v !== A && v !== B) ||
      nonZh.find(v => v.lang?.toLowerCase().startsWith('zh')) ||
      null;

    const set: VSel[] = [];
    if (A) set.push({ label: 'A', voice: A });
    if (B && B !== A) set.push({ label: 'B', voice: B });
    if (C && C !== A && C !== B) set.push({ label: 'C', voice: C });

    // Ensure we end up with 3 if possible (pad with any others)
    const extras = voices.filter(v => !set.some(s => s.voice === v));
    while (set.length < 3 && extras.length) {
      set.push({ label: String.fromCharCode(65 + set.length), voice: extras.shift()! });
    }

    // Trim to at most 3
    return set.slice(0, 3);
  }, [voices]);

  const speak = (idx: number) => {
    if (!supported) return;
    const sel = picks[idx];
    if (!sel) return;
    const synth = window.speechSynthesis;
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = sel.voice || null;
      u.lang = sel.voice?.lang || lang;
      u.rate = rate;
      u.pitch = pitch;
      u.onstart = () => setSpeakingIdx(idx);
      u.onend = () => setSpeakingIdx(null);
      u.onerror = () => setSpeakingIdx(null);
      synth.speak(u);
    } catch {
      // ignore
    }
  };

  if (!supported) {
    return <span className="text-xs opacity-50" title="Speech not supported">🔇</span>;
  }

  return (
    <div className={className}>
      {picks.map((p, i) => (
        <button
          key={i}
          onClick={() => speak(i)}
          className={`px-2 py-1 border rounded bg-white text-sm ${speakingIdx === i ? 'opacity-60' : ''}`}
          title={p.voice?.name || 'Voice'}
          aria-pressed={speakingIdx === i}
        >
          🔊 {p.label}
        </button>
      ))}
    </div>
  );
}
