// app/streak/page.tsx
'use client';

import StreakCalendar from '../../components/StreakCalendar';
import Link from 'next/link';

export default function StreakPage() {
  return (
    <main className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-3">Streak</h1>
      <div className="mb-4 text-sm opacity-70">
        Counts any activity (learn or review) per day.
      </div>
      <div className="mb-6">
        <StreakCalendar />
      </div>
      <div className="text-sm flex gap-4">
        <Link href="/study" className="underline">Study</Link>
        <Link href="/learn" className="underline">Learn</Link>
        <Link href="/review" className="underline">Review</Link>
      </div>
    </main>
  );
}
