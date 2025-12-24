// components/DailyTargetPicker.tsx
'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase-browser';

const LEARN_CHOICES = [
  { v: 5,  label: 'Light' },
  { v: 10, label: 'Standard' },
  { v: 15, label: 'Focus' },
  { v: 20, label: 'Intense' },
];

export default function DailyTargetPicker() {
  const [uid, setUid] = useState<string | null>(null);
  const [learn, setLearn] = useState<number>(10);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      setUid(auth.user.id);

      const { data: prof } = await supabase
        .from('profiles')
        .select('daily_learn_target')
        .eq('user_id', auth.user.id)
        .maybeSingle();

      if (typeof prof?.daily_learn_target === 'number') setLearn(prof.daily_learn_target);
    })();
  }, []);

  const save = async () => {
    if (!uid) return;
    setBusy(true);
    setMsg(null);
    try {
      await supabase.from('profiles').upsert({
        user_id: uid,
        daily_learn_target: learn,
      }, { onConflict: 'user_id' });
      setMsg('Saved ✓');
      setTimeout(()=>setMsg(null), 1500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 font-medium">Daily Learn Target</div>
        <div className="flex gap-2">
          {LEARN_CHOICES.map(c => (
            <button
              key={c.v}
              className={`px-3 py-1 border rounded ${learn===c.v ? 'bg-black text-white' : 'bg-white'}`}
              onClick={() => setLearn(c.v)}
              disabled={!uid || busy}
              title={c.label}
            >
              {c.v} <span className="text-[11px] opacity-80 ml-1">{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <button className="px-3 py-2 border rounded bg-white" onClick={save} disabled={!uid || busy}>
          Save
        </button>
        {msg && <span className="ml-3 text-sm opacity-80">{msg}</span>}
      </div>
    </div>
  );
}
