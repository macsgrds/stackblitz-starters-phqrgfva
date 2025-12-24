'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NavDueBadge from './NavDueBadge';
import TodayProgress from './TodayProgress';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/study', label: 'Study' },
  { href: '/learn', label: 'Learn' },
  // Review will be rendered via NavDueBadge
  { href: '/speed', label: 'Speed' },
  { href: '/streak', label: 'Streak' },
  { href: '/feed', label: 'Feed' },
  { href: '/me', label: 'Me' },
  { href: '/settings', label: 'Settings' },
  { href: '/login', label: 'Login' },
];

export default function Nav() {
  const path = usePathname();

  return (
    <nav className="flex items-center justify-between gap-4 mb-4 text-sm">
      {/* Left side: main links */}
      <div className="flex flex-wrap items-center gap-3">
        {LINKS.map((l) => {
          const active = path === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={active ? 'font-semibold underline' : 'hover:underline'}
            >
              {l.label}
            </Link>
          );
        })}

        {/* Review link with due-badge */}
        <div>
          <NavDueBadge />
        </div>
      </div>

      {/* Right side: today progress (only when logged in) */}
      <div>
        <TodayProgress />
      </div>
    </nav>
  );
}
