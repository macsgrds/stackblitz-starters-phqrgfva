// app/me/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase-browser';
import StreakCalendar from '../../components/StreakCalendar';

type Counts = {
  todayLearned: number;
  todayReviewed: number;
  wordsPlanted: number;
  memesMade: number;
  votesCast: number;
  prefsPicked: number;
};

export default function MePage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string|null>(null);
  const [counts, setCounts] = useState<Counts>({
    todayLearned: 0, todayReviewed: 0, wordsPlanted: 0, memesMade: 0, votesCast: 0, prefsPicked: 0
  });
  const [target, setTarget] = useState<number>(10);
  const [saving, setSaving] = useState(false);

  const today = useMemo(() => new Date().toISOString().slice(0,10), []);

  useEffect(() => {
    (async () => {
      setLoading(true); setErr(null);

      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setErr('Please log in.'); setLoading(false); return; }
      setMe({ id: auth.user.id, email: auth.user.email });

      // profile target
      const { data: prof } = await supabase.from('profiles')
        .select('daily_learn_target')
        .eq('user_id', auth.user.id).maybeSingle();
      setTarget(typeof prof?.daily_learn_target === 'number' ? prof!.daily_learn_target : 10);

      // today progress
      const { data: udp } = await supabase.from('user_daily_progress')
        .select('learned_count,reviewed_count')
        .eq('user_id', auth.user.id).eq('day', today).maybeSingle();

      // planted words = SRS rows for user
      const { count: plantedCount } = await supabase.from('user_word_srs')
        .select('word_id', { count: 'exact', head: true })
        .eq('user_id', auth.user.id);

      // memes made
      const { count: memesCount } = await supabase.from('memes')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', auth.user.id);

      // votes cast
      const { count: votesCount } = await supabase.from('meme_votes')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', auth.user.id);

      // preferred mems
      const { count: prefsCount } = await supabase.from('user_word_prefs')
        .select('word_id', { count: 'exact', head: true })
        .eq('user_id', auth.user.id);

      setCounts({
        todayLearned: udp?.learned_count ?? 0,
        todayReviewed: udp?.reviewed_count ?? 0,
        wordsPlanted: plantedCount ?? 0,
        memesMade: memesCount ?? 0,
        votesCast: votesCount ?? 0,
        prefsPicked: prefsCount ?? 0,
      });

      setLoading(false);
    })();
  }, [today]);

  const saveTarget = async () => {
    if (!me.id) return;
    setSaving(true);
    await supabase.from('profiles').upsert(
      { user_id: me.id, daily_learn_target: target },
      { onConflict: 'user_id' }
    );
    setSaving(false);
  };

  return (
    <main className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-2">My Profile</h1>
      <div className="text-sm opacity-70 mb-4">{me.email ?? 'Not logged in'}</div>

      {err && <div className="mb-3 text-red-600">{err}</div>}
      {loading && <div>Loading…</div>}

      {!loading && !err && (
        <>
          {/* Quick stats */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
            <StatCard label="Today learned" value={counts.todayLearned} />
            <StatCard label="Today reviewed" value={counts.todayReviewed} />
            <StatCard label="Words planted" value={counts.wordsPlanted} />
            <StatCard label="Memes made" value={counts.memesMade} />
            <StatCard label="Votes cast" value={counts.votesCast} />
            <StatCard label="Preferred mems" value={counts.prefsPicked} />
          </div>

          {/* Daily learn target (new words only) */}
          <div className="p-4 border rounded bg-white mb-6">
            <div className="mb-2 font-medium">Daily learn target</div>
            <div className="text-sm opacity-70 mb-3">New words per day (does not include reviews).</div>
            <div className="flex items-center gap-2">
              {[5,10,15,20].map(n => (
                <button
                  key={n}
                  onClick={() => setTarget(n)}
                  className={`px-3 py-1 border rounded ${target===n ? 'bg-black text-white' : 'bg-white'}`}
                >
                  {n}
                </button>
              ))}
              <button
                onClick={saveTarget}
                disabled={saving}
                className="ml-3 px-3 py-1 border rounded bg-white disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
            <div className="mt-2 text-xs opacity-60">
              Tip: /learn uses this cap. You can still do unlimited /review.
            </div>
          </div>

          {/* Streak heatmap */}
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-2">Streak</h2>
            <StreakCalendar />
          </div>

          {/* Shortcuts */}
          <div className="text-sm flex gap-4">
            <Link href="/study" className="underline">Study</Link>
            <Link href="/learn" className="underline">Learn</Link>
            <Link href="/review" className="underline">Review</Link>
            <Link href="/speed" className="underline">Speed</Link>
          </div>
        </>
      )}
    </main>
  );
}

function StatCard({ label, value }: { label:string; value:number }) {
  return (
    <div className="p-3 border rounded bg-white">
      <div className="text-xl font-semibold">{value}</div>
      <div className="text-xs opacity-60">{label}</div>
    </div>
  );
}
