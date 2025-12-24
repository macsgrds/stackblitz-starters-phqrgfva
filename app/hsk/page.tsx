// app/hsk/page.tsx
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase-browser';

export default function HskIndexPage() {
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        setErr(null);

        // Query each level's count using HEAD requests (no rows returned, only count)
        const levels = [1, 2, 3, 4, 5, 6];
        const results = await Promise.all(
          levels.map(async (lvl) => {
            const { count, error } = await supabase
              .from('words')
              .select('id', { count: 'exact', head: true })
              .eq('hsk_level', lvl);
            if (error) throw error;
            return { lvl, count: count ?? 0 };
          })
        );

        const map: Record<number, number> = {};
        results.forEach(({ lvl, count }) => (map[lvl] = count));
        setCounts(map);
      } catch (e: any) {
        setErr(e.message ?? 'Failed to load counts');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <main className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-3">HSK Courses</h1>

      {err && <div className="mb-3 text-red-600 text-sm">{err}</div>}
      {loading && <div>Loading…</div>}

      {!loading && (
        <div className="grid md:grid-cols-2 gap-3">
          {[1, 2, 3, 4, 5, 6].map((level) => {
            const total = counts[level] ?? 0;
            const setSize = 20;
            const sets = Math.max(1, Math.ceil(total / setSize));
            return (
              <Link
                key={level}
                href={`/hsk/${level}`}
                className="border rounded p-4 bg-white hover:bg-neutral-50"
              >
                <div className="text-xl font-semibold">HSK {level}</div>
                <div className="opacity-70 text-sm mt-1">
                  {total} words • {sets} sets of {setSize}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
