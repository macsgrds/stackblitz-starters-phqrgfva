// app/hsk/[level]/page.tsx
'use client';

import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabase-browser';

type Word = { id:number };

const SET_SIZE = 20;

export default function HskLevelSetsPage() {
  const params = useParams();
  const level = useMemo(() => {
    const n = Number(params.level);
    return Number.isFinite(n) && n >= 1 && n <= 6 ? n : null;
  }, [params.level]);

  const [total, setTotal] = useState(0);
  const [learnedBySet, setLearnedBySet] = useState<number[]>([]);
  const [me, setMe] = useState<string|null>(null);

  useEffect(() => {
    if (!level) return;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      setMe(auth.user?.id ?? null);

      // total words for this level
      const { data: words } = await supabase
        .from('words')
        .select('id', { count: 'exact', head: true })
        .eq('hsk_level', level);
      const tot = words?.length ?? 0; // head:true returns no rows; use count via another call:
      // Workaround for count with App Router + Supabase: fetch ids and use length if needed
      const { data: ids } = await supabase
        .from('words')
        .select('id')
        .eq('hsk_level', level)
        .order('id', { ascending: true })
        .limit(10000);
      const totalCount = (ids ?? []).length;
      setTotal(totalCount);

      if (auth.user) {
        const sets = Math.max(1, Math.ceil(totalCount / SET_SIZE));
        const learnedCounts: number[] = [];
        for (let s = 0; s < sets; s++) {
          const start = s * SET_SIZE;
          const sliceIds = (ids ?? []).slice(start, start + SET_SIZE).map(w => w.id);
          if (sliceIds.length === 0) { learnedCounts.push(0); continue; }
          const { data: mine } = await supabase
            .from('user_word_srs')
            .select('word_id')
            .eq('user_id', auth.user.id)
            .in('word_id', sliceIds);
          learnedCounts.push((mine ?? []).length);
        }
        setLearnedBySet(learnedCounts);
      }
    })();
  }, [level]);

  if (!level) return notFound();

  const sets = Math.max(1, Math.ceil(total / SET_SIZE));

  return (
    <main className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-2">
        <h1 className="text-2xl font-semibold">HSK {level} — Sets</h1>
        <Link href="/hsk" className="ml-auto underline text-sm">Back</Link>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {Array.from({ length: sets }).map((_, ix) => {
          const start = ix * SET_SIZE;
          const learned = learnedBySet[ix] ?? 0;
          return (
            <div key={ix} className="border rounded p-4 bg-white">
              <div className="text-lg font-semibold">Set {ix + 1}</div>
              <div className="text-sm opacity-70 mb-2">
                Words {start + 1}–{Math.min(start + SET_SIZE, total)}
              </div>
              <div className="mb-2 text-sm">Learned in set: {learned} / {Math.min(SET_SIZE, total - start)}</div>
              <div className="flex gap-2">
                <Link
                  href={`/learn/session?hsk=${level}&offset=${start}&size=${SET_SIZE}`}
                  className="px-3 py-1 border rounded bg-white"
                >
                  Start set
                </Link>
                <Link
                  href={`/study?hsk=${level}`}
                  className="px-3 py-1 border rounded bg-white"
                >
                  Study list
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
