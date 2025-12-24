// Simple Web Speech helpers with warm-up to avoid first-utterance lag.

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesReady = false;

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const v = window.speechSynthesis.getVoices();
    if (v && v.length) {
      cachedVoices = v;
      voicesReady = true;
      resolve(cachedVoices);
      return;
    }
    const handler = () => {
      const vv = window.speechSynthesis.getVoices();
      if (vv && vv.length) {
        cachedVoices = vv;
        voicesReady = true;
        window.speechSynthesis.removeEventListener('voiceschanged', handler);
        resolve(cachedVoices);
      }
    };
    window.speechSynthesis.addEventListener('voiceschanged', handler);
    // Fallback: poke the synthesis engine
    window.speechSynthesis.getVoices();
  });
}

export async function hasMandarin(): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  if (!voicesReady) await loadVoices().catch(()=>{});
  return cachedVoices.some(v =>
    /zh/i.test(v.lang || '') ||
    /chinese|mandarin|普通话|國語|国语/i.test(v.name || '')
  );
}

function pickMandarinVoice(preferredIndex = 0): SpeechSynthesisVoice | null {
  if (!cachedVoices.length) return null;
  const zh = cachedVoices.filter(v =>
    /zh/i.test(v.lang || '') ||
    /chinese|mandarin|普通话|國語|国语/i.test(v.name || '')
  );
  if (zh.length) return zh[Math.min(preferredIndex, zh.length - 1)];
  // Fallback: any voice
  return cachedVoices[0] || null;
}

/**
 * Warm the TTS engine with a silent utterance to remove first-utterance lag.
 * Call this once right before starting a session (e.g., during countdown).
 */
export async function warmTTS(): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!voicesReady) await loadVoices().catch(()=>{});
  const voice = pickMandarinVoice(0);
  if (!voice) return;

  // Silent “.” that is immediately canceled; volume 0 = inaudible but spins up the engine.
  const u = new SpeechSynthesisUtterance('.');
  u.voice = voice;
  u.volume = 0;
  u.rate = 1;
  u.pitch = 1;

  return new Promise<void>((resolve) => {
    const done = () => {
      try { window.speechSynthesis.cancel(); } catch {}
      resolve();
    };
    u.onend = done;
    u.onerror = done;
    try {
      window.speechSynthesis.speak(u);
      // Safety timeout in case some engines don't fire events for silent utterances
      setTimeout(done, 300);
    } catch {
      resolve();
    }
  });
}

/**
 * Speak given Chinese text with an optional voice index (0,1,2… among zh voices).
 * Resolves when playback ends.
 */
export async function speakWait(text: string, preferredIndex = 0): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!voicesReady) await loadVoices().catch(()=>{});
  const voice = pickMandarinVoice(preferredIndex);
  if (!voice) return;

  // Cancel anything still queued
  try { window.speechSynthesis.cancel(); } catch {}

  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.rate = 1;   // keep natural
  u.pitch = 1;
  u.volume = 1;

  return new Promise<void>((resolve) => {
    const done = () => resolve();
    u.onend = done;
    u.onerror = done;
    try { window.speechSynthesis.speak(u); } catch { resolve(); }
  });
}
