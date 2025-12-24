// components/HskPicker.tsx
'use client';

import { useRouter, useSearchParams } from 'next/navigation';

const LEVELS = [1, 2, 3, 4, 5, 6];

export default function HskPicker({ param = 'hsk' }: { param?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const current = Number(sp.get(param) ?? 1);

  const onChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const url = new URL(window.location.href);
    url.searchParams.set(param, e.target.value);
    router.push(url.pathname + '?' + url.searchParams.toString());
  };

  return (
    <label className="text-sm flex items-center gap-2">
      HSK:
      <select
        value={current}
        onChange={onChange}
        className="border rounded px-2 py-1 bg-white"
      >
        {LEVELS.map(l => <option key={l} value={l}>HSK {l}</option>)}
      </select>
    </label>
  );
}
