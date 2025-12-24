// components/TtsButton.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';

type Props = {
  text: string;          // what to speak (hanzi or pinyin+meaning)
  lang?: string;         // default zh-CN
  rate?: number;         // 0.1–10 (default 1)
  pitch?: number;        // 0–2 (default 1)
  title?: string;        // tooltip
  className?: string;    // optional button classes
};

export default function TtsButton({
  text,
  lang = 'zh-CN',
  rate = 1,
  pitch = 1,
  title = 'Play audio',
  className = 'px-2 py-1 border rounded bg-white text-sm'
}: Props) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Load voices (some browsers populate async)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.onvoiceschanged = load;
    setSupported(true);
    return () => { synth.onvoiceschanged = null as any; };
  }, []);

  const voice = useMemo(() => {
    if (!voices.length) return null;
    // Prefer zh-CN or any Chinese voice; fallback to first
    const zh = voices.find(v => v.lang?.toLowerCase().startsWith(lang.toLowerCase()));
    const cn = voices.find(v => v.lang?.toLowerCase().includes('zh'));
    return zh ?? cn ?? voices[0];
  }, [voices, lang]);

  const onClick = () => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    try {
      synth.cancel(); // stop previous
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice || null;
      u.lang = voice?.lang || lang;
      u.rate = rate;
      u.pitch = pitch;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      synth.speak(u);
    } catch {
      // ignore
    }
  };

  if (!supported) {
    return <span className="text-xs opacity-50" title="Speech not supported">🔇</span>;
  }
  return (
    <button onClick={onClick} title={title} className={className} aria-pressed={speaking}>
      {speaking ? '⏹ Stop' : '🔊'}
    </button>
  );
}
