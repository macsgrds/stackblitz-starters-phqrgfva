// app/page.tsx
'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase-browser';

type ResumeInfo = { href:string; label:string } | null;

export default function HomePage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [dueCount, setDueCount] = useState<number>(0);
  const [resume, setResume] = useState<ResumeInfo>(null);

  // find last saved learn session key in localStorage (we save keys like: hmt:session:<uid>:hsk<level>:off<offset>:lim<size>)
  const findResume = (): ResumeInfo => {
    try {
      const keys = Object.keys(localStorage);
      // Prefer the most recently modified key (we’ll just take the last matching key we see)
      const myKeys = keys.filter(k => k.startsWith('hmt:session:'));
      if (!myKeys.length) return null;
      // pick the last key; parse hsk/off/lim from key; index from value
      const lastKey = myKeys[myKeys.length - 1];
      const m = lastKey.match(/hsk(\d):off(\d+):lim(\d+)/);
      const valRaw = localStorage.getItem(lastKey) || '';
      let idx = 0;
      try {
        const val = JSON.parse(valRaw);
        if (typeof val?.i === 'number') idx = val.i;
      } catch {}
      if (!m) return null;
      const hsk = Number(m[1]);
      const off = Number(m[2]);
      const lim = Number(m[3]);
      return {
        href: `/learn/session?hsk=${hsk}&offset=${off}&size=${lim}`,
        label: `HSK ${hsk} • Set start ${off + 1} • card ${idx + 1}`,
      };
    } catch {
      return null;
    }
  };

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) setMe({ id: auth.user.id, email: auth.user.email });

      // Due count (fallback simple query)
      if (auth.user) {
        const today = new Date().toISOString();
        const { data } = await supabase
          .from('user_word_srs')
          .select('word_id', { count: 'exact', head: true })
          .eq('user_id', auth.user.id)
          .lte('next_due', today);
        // Supabase returns count on the object when head:true
        // @ts-ignore
        setDueCount(data?.length ?? (typeof (data as any)?.count === 'number' ? (data as any).count : 0));
      }

      setResume(findResume());
    })();
  }, []);

  return (
    <main className="max-w-5xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold">HSK Meme Trainer</h1>
        <div className="opacity-70">Memrise-style learning with community mems.</div>
      </div>

      {/* Top actions */}
      <div className="grid md:grid-cols-3 gap-3 mb-6">
        <div className="border rounded p-4 bg-white">
          <div className="text-sm opacity-70 mb-1">Continue</div>
          {resume ? (
            <Link href={resume.href} className="inline-block px-3 py-2 border rounded bg-white hover:bg-neutral-50">
              Resume: {resume.label}
            </Link>
          ) : (
            <div className="text-sm opacity-70">
              No saved session. Start at <Link href="/hsk" className="underline">HSK</Link> or <Link href="/learn" className="underline">Learn</Link>.
            </div>
          )}
        </div>

        <div className="border rounded p-4 bg-white">
          <div className="text-sm opacity-70 mb-1">Reviews</div>
          <Link href="/review" className="inline-flex items-center gap-2 px-3 py-2 border rounded bg-white hover:bg-neutral-50">
            Go to Review
            <span className="ml-2 inline-block px-2 py-0.5 text-xs border rounded">
              {dueCount}
            </span>
          </Link>
          <div className="text-xs opacity-60 mt-1">Due cards now</div>
        </div>

        <div className="border rounded p-4 bg-white">
          <div className="text-sm opacity-70 mb-1">Community</div>
          <Link href="/feed" className="inline-block px-3 py-2 border rounded bg-white hover:bg-neutral-50">
            Open Feed
          </Link>
          <div className="text-xs opacity-60 mt-1">Browse latest mems</div>
        </div>
      </div>

      {/* HSK picker */}
      <div className="border rounded p-4 bg-white">
        <div className="text-sm opacity-70 mb-2">Courses</div>
        <div className="flex flex-wrap gap-2">
          {[1,2,3,4,5,6].map(lvl => (
            <Link key={lvl} href={`/hsk/${lvl}`} className="px-3 py-2 border rounded bg-white hover:bg-neutral-50">
              HSK {lvl}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
