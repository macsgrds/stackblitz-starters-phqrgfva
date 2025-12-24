'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase-browser';
import { loadAudioPrefs, saveAudioPrefs, type AudioPrefs } from '../../lib/prefs';

export default function SettingsPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });

  // Daily learn target
  const [target, setTarget] = useState<number>(10);
  const [savingTarget, setSavingTarget] = useState(false);

  // Audio on/off (local)
  const [audio, setAudio] = useState<AudioPrefs>({ muteAll:false });

  // HSK level + set (DB-backed)
  const [hskLevel, setHskLevel] = useState<number>(1);
  const [hskSet, setHskSet]     = useState<number>(1);
  const [savingHSK, setSavingHSK] = useState(false);

  // For showing how many sets exist per level (computed from words_hsk_sets)
  const [setsPerLevel, setSetsPerLevel] = useState<Record<number, number>>({});

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) setMe({ id: auth.user.id, email: auth.user.email });

      // Load DB-backed prefs
      if (auth.user) {
        const r = await supabase
          .from('user_prefs')
          .select('daily_learn_target,current_hsk_level,current_hsk_set')
          .eq('user_id', auth.user.id)
          .maybeSingle();
        if (!r.error && r.data) {
          if (typeof r.data.daily_learn_target === 'number') setTarget(r.data.daily_learn_target);
          if (typeof r.data.current_hsk_level === 'number') setHskLevel(r.data.current_hsk_level);
          if (typeof r.data.current_hsk_set === 'number') setHskSet(r.data.current_hsk_set);
        }
      }

      // Audio (local)
      setAudio(loadAudioPrefs());

      // How many sets exist per level (so UI can clamp set number)
      // We query the view and count max set_no by level.
      const agg = await supabase
        .from('words_hsk_sets')
        .select('hsk_level,set_no');
      if (!agg.error && agg.data) {
        const maxBy: Record<number, number> = {};
        for (const row of agg.data as any[]) {
          const lvl = row.hsk_level as number;
          const s   = row.set_no as number;
          maxBy[lvl] = Math.max(maxBy[lvl] ?? 0, s);
        }
        setSetsPerLevel(maxBy);
      }
    })();
  }, []);

  async function saveTarget() {
    if (!me.id) return;
    setSavingTarget(true);
    await supabase
      .from('user_prefs')
      .upsert({ user_id: me.id, daily_learn_target: target }, { onConflict: 'user_id' });
    setSavingTarget(false);
  }

  async function saveHSK() {
    if (!me.id) return;
    setSavingHSK(true);
    // Clamp set to available range for this level
    const maxSet = setsPerLevel[hskLevel] ?? 1;
    const clampedSet = Math.max(1, Math.min(hskSet, maxSet));
    setHskSet(clampedSet);

    await supabase
      .from('user_prefs')
      .upsert({ user_id: me.id, current_hsk_level: hskLevel, current_hsk_set: clampedSet }, { onConflict: 'user_id' });
    setSavingHSK(false);
  }

  function toggleMute() {
    const next = { muteAll: !audio.muteAll };
    setAudio(next);
    saveAudioPrefs(next);
  }

  const maxSetForLevel = setsPerLevel[hskLevel] ?? 1;

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-2">Settings</h1>
      {me.email && <div className="text-xs opacity-70 mb-4">Logged in as {me.email}</div>}

      {/* Daily target */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-2">Daily Learn Target</h2>
        <div className="text-sm opacity-80 mb-2">New words per day (does not include reviews).</div>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            {v:5,label:'5 Light'},
            {v:10,label:'10 Standard'},
            {v:15,label:'15 Focus'},
            {v:20,label:'20 Intense'}
          ].map(({v,label}) => (
            <button
              key={v}
              onClick={()=>setTarget(v)}
              className={`px-3 py-1 border rounded ${target===v ? 'bg-black text-white' : 'bg-white'}`}
            >
              {label}
            </button>
          ))}
          <button onClick={saveTarget} disabled={savingTarget} className="ml-3 px-3 py-1 border rounded bg-white">
            {savingTarget ? 'Saving…' : 'Save'}
          </button>
        </div>
        <div className="text-xs opacity-70 mt-2">Tip: /learn uses this cap. You can still do unlimited /review.</div>
      </section>

      {/* HSK level + set */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-2">Guided Session Scope</h2>
        <div className="text-sm opacity-80 mb-2">
          /learn will pull only from your selected HSK level &amp; 20-word set (like old Memrise “sets”).
        </div>

        <div className="flex items-center gap-2 flex-wrap mb-3">
          {[1,2,3,4,5,6].map(v=>(
            <button
              key={v}
              onClick={()=>{ setHskLevel(v); setHskSet(1); }}
              className={`px-3 py-1 border rounded ${hskLevel===v ? 'bg-black text-white' : 'bg-white'}`}
            >
              HSK {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-sm">Set:</label>
          <input
            type="number"
            min={1}
            max={maxSetForLevel}
            value={hskSet}
            onChange={(e)=>setHskSet(Math.max(1, Math.min(Number(e.target.value||1), maxSetForLevel)))}
            className="w-20 border rounded px-2 py-1"
          />
          <div className="text-xs opacity-70">of ~{maxSetForLevel || 1} sets</div>
          <button onClick={saveHSK} disabled={savingHSK} className="ml-2 px-3 py-1 border rounded bg-white">
            {savingHSK ? 'Saving…' : 'Save'}
          </button>
        </div>
        <div className="text-xs opacity-70 mt-2">
          Each set ≈ 20 words. When a set finishes, you can bump the set number here.
        </div>
      </section>

      {/* Audio */}
      <section>
        <h2 className="text-lg font-semibold mb-2">Audio</h2>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={audio.muteAll} onChange={toggleMute} />
          <span>Mute all audio</span>
        </label>
        <div className="text-xs opacity-70 mt-2">
          Advance timing is identical whether muted or not.
        </div>
      </section>
    </main>
  );
}
