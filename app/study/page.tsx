'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase-browser';

type Word = { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };

export default function StudyPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [loading, setLoading] = useState(true);
  const [all, setAll] = useState<Word[]>([]);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<number|0>(0); // 0 = All

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) setMe({ id: auth.user.id, email: auth.user.email });

      // Load a healthy chunk; order HSK then ID (stable, predictable like old Memrise sets)
      const { data, error } = await supabase
        .from('words')
        .select('id,hanzi,pinyin,meaning,hsk_level')
        .order('hsk_level', { ascending: true })
        .order('id', { ascending: true })
        .limit(500);
      if (!error && data) setAll(data);
      setLoading(false);
    })();
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter(w => {
      if (level && w.hsk_level !== level) return false;
      if (!term) return true;
      // allow searching hanzi, pinyin (tone-insensitive), and meaning
      const norm = (s:string)=> s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      const pinyinNorm = norm(w.pinyin).replace(/\s+/g,'');
      const termNorm   = norm(term).replace(/\s+/g,'');
      return (
        w.hanzi.includes(term) ||
        pinyinNorm.includes(termNorm) ||
        (w.meaning || '').toLowerCase().includes(term)
      );
    });
  }, [all, q, level]);

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-2">Study (HSK browser)</h1>
      {me.email && <div className="text-xs opacity-70 mb-3">Logged in as {me.email}</div>}

      {/* Controls */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
        <input
          className="border rounded px-3 py-2 w-full md:w-72"
          placeholder="Search: 汉字 / pinyin / meaning"
          value={q}
          onChange={e=>setQ(e.target.value)}
        />

        <div className="flex items-center gap-2 flex-wrap">
          <LevelButton cur={level} set={setLevel} val={0} label="All" />
          <LevelButton cur={level} set={setLevel} val={1} label="HSK 1" />
          <LevelButton cur={level} set={setLevel} val={2} label="HSK 2" />
          <LevelButton cur={level} set={setLevel} val={3} label="HSK 3" />
          <LevelButton cur={level} set={setLevel} val={4} label="HSK 4" />
          <LevelButton cur={level} set={setLevel} val={5} label="HSK 5" />
          <LevelButton cur={level} set={setLevel} val={6} label="HSK 6" />
        </div>
      </div>

      {loading && <div className="opacity-70 text-sm">Loading…</div>}

      {!loading && filtered.length === 0 && (
        <div className="opacity-70 text-sm">No results. Try another term or level.</div>
      )}

      {/* Grid list */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map(w => (
          <div key={w.id} className="border rounded p-3 bg-white">
            <div className="flex items-baseline justify-between mb-2">
              <div className="text-2xl">{w.hanzi}</div>
              <div className="text-xs opacity-70">HSK {w.hsk_level}</div>
            </div>
            <div className="text-sm opacity-80">{w.pinyin}</div>
            <div className="text-sm opacity-80 mb-3">{prettyMeaning(w.meaning)}</div>

            <div className="flex items-center gap-2">
              <Link href={`/word/${w.id}/mems`} className="px-2 py-1 border rounded bg-white text-sm">See mems</Link>
              <Link href={`/create?word_id=${w.id}`} className="px-2 py-1 border rounded bg-white text-sm">Create meme →</Link>
              <Link href={`/learn?add=${w.id}`} className="px-2 py-1 border rounded bg-white text-sm">Add to Learn</Link>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

function prettyMeaning(s: string){return s.replace(/\s*;\s*/g,' · ').replace(/\s*,\s*/g,' · ').trim();}

function LevelButton({
  cur, set, val, label
}: { cur:number|0; set:(n:number|0)=>void; val:number|0; label:string }) {
  const active = cur === val;
  return (
    <button
      onClick={()=>set(val)}
      className={`px-3 py-1 border rounded ${active ? 'bg-black text-white' : 'bg-white'}`}
    >
      {label}
    </button>
  );
}
