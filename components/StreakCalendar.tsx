// components/StreakCalendar.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase-browser';

type Row = { day: string; learned_count: number|null; reviewed_count: number|null };

const iso = (d: Date) => d.toISOString().slice(0,10);
const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate()+n); return c; };

export default function StreakCalendar() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setUid(null); setRows([]); setLoading(false); return; }
      setUid(auth.user.id);

      const today = new Date();
      const start = addDays(today, -59);
      const { data } = await supabase
        .from('user_daily_progress')
        .select('day,learned_count,reviewed_count')
        .eq('user_id', auth.user.id)
        .gte('day', iso(start))
        .lte('day', iso(today));

      const byDay = new Map<string, Row>();
      (data ?? []).forEach(r => byDay.set((r as any).day, {
        day: (r as any).day,
        learned_count: (r as any).learned_count,
        reviewed_count: (r as any).reviewed_count,
      }));

      const series: Row[] = [];
      for (let i=0;i<60;i++) {
        const d = iso(addDays(start, i));
        series.push(byDay.get(d) ?? { day: d, learned_count: 0, reviewed_count: 0 });
      }
      setRows(series);
      setLoading(false);
    })();
  }, []);

  const { currentStreak, bestStreak } = useMemo(() => {
    let best = 0, run = 0;
    for (const r of rows) {
      const active = (r.learned_count ?? 0) > 0 || (r.reviewed_count ?? 0) > 0;
      if (active) { run++; best = Math.max(best, run); } else run = 0;
    }
    let cur = 0;
    for (let i=rows.length-1; i>=0; i--) {
      const active = (rows[i].learned_count ?? 0) > 0 || (rows[i].reviewed_count ?? 0) > 0;
      if (active) cur++; else break;
    }
    return { currentStreak: cur, bestStreak: best };
  }, [rows]);

  if (!uid) return <p className="text-sm opacity-70">Log in to see your streak.</p>;
  if (loading) return <p className="text-sm opacity-70">Loading…</p>;

  // Render as a plain CSS grid (no Tailwind required)
  const cols = Math.ceil(60 / 7); // number of columns
  const cell = { width: 14, height: 14 }; // px
  const gap = 3;

  const shade = (r: Row) => {
    const total = (r.learned_count ?? 0) + (r.reviewed_count ?? 0);
    if (total <= 0) return '#e5e5e5';   // neutral-200
    if (total < 3)  return '#bbf7d0';   // emerald-200
    if (total < 6)  return '#86efac';   // emerald-300
    if (total < 10) return '#4ade80';   // emerald-400
    return '#22c55e';                   // emerald-500
  };

  const gridStyle: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: `repeat(${cols}, ${cell.width}px)`,
    gridAutoRows: `${cell.height}px`,
    gap,
    padding: 8,
    border: '1px solid rgba(0,0,0,0.08)',
    borderRadius: 8,
    background: 'white',
    width: cols * (cell.width + gap) - gap + 16, // approximate container width
    overflowX: 'auto'
  };

  // Arrange into 7 rows (Mon–Sun style) and fill columns left→right
  const cells: Row[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < 7; r++) {
      const idx = c * 7 + r;
      if (idx < rows.length) cells.push(rows[idx]);
    }
  }

  return (
    <div>
      <div className="mb-2 text-sm opacity-70">
        Current streak: <b>{currentStreak}</b> • Best: <b>{bestStreak}</b>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <div style={gridStyle}>
          {cells.map((r, i) => (
            <div
              key={r.day + i}
              title={`${r.day} • Learn:${r.learned_count ?? 0} • Review:${r.reviewed_count ?? 0}`}
              style={{
                width: cell.width,
                height: cell.height,
                backgroundColor: shade(r),
                borderRadius: 3,
                border: '1px solid rgba(0,0,0,0.05)'
              }}
            />
          ))}
        </div>
      </div>

      <div className="mt-2 text-[11px] opacity-60">Last 60 days</div>
    </div>
  );
}

