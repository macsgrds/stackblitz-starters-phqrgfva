// components/TodayProgress.tsx
'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase-browser';

type Prog = { learned_count:number; learn_target:number };

export default function TodayProgress() {
  const [p, setP] = useState<Prog | null>(null);

  useEffect(() => {
    let t: any;
    const load = async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setP(null); return; }

      const uid = auth.user.id;
      const today = new Date().toISOString().slice(0,10);

      const [{ data: prof }, { data: udp }] = await Promise.all([
        supabase.from('profiles')
          .select('daily_learn_target')
          .eq('user_id', uid).maybeSingle(),
        supabase.from('user_daily_progress')
          .select('learned_count')
          .eq('user_id', uid)
          .eq('day', today)
          .maybeSingle()
      ]);

      setP({
        learned_count: udp?.learned_count ?? 0,
        learn_target:  prof?.daily_learn_target ?? 10,
      });
    };
    load();
    t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  if (!p) return null;

  return (
    <span className="text-xs opacity-70">
      Today: Learn {p.learned_count}/{p.learn_target}
    </span>
  );
}
