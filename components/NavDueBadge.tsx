// components/NavDueBadge.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabase-browser';

export default function NavDueBadge() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let timer: any;
    const load = async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setCount(null); return; }
      const nowISO = new Date().toISOString();
      const { count } = await supabase
        .from('user_word_srs')
        .select('word_id', { count: 'exact', head: true })
        .lte('next_due', nowISO);
      setCount(count ?? 0);
    };
    load();
    timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  const badge =
    typeof count === 'number' && count > 0
      ? ` (${count > 99 ? '99+' : count})`
      : '';

  return (
    <Link href="/review" className="relative">
      Review{badge}
    </Link>
  );
}
