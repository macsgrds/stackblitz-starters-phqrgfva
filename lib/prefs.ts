// lib/prefs.ts
export type AudioPrefs = {
  muteAll: boolean;   // single global toggle
};

const KEY = 'hsk.audio.prefs.simple.v1';

export function loadAudioPrefs(): AudioPrefs {
  if (typeof window === 'undefined') return { muteAll: false };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { muteAll: false };
    const p = JSON.parse(raw);
    return { muteAll: !!p.muteAll };
  } catch {
    return { muteAll: false };
  }
}

export function saveAudioPrefs(p: AudioPrefs) {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
}
