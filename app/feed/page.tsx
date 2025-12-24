// app/feed/page.tsx
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase-browser';

type Row = {
  id:number;
  image_url:string;
  top_text:string|null;
  bottom_text:string|null;
  score:number|null;
  word_id:number;
  word?: { id:number; hanzi:string; pinyin:string; meaning:string; hsk_level:number };
};

export default function FeedPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string|null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setErr(null);

      // 1) Try the view with scores
      let base: Row[] = [];
      const view = await supabase
        .from('memes_with_counts')
        .select('id,image_url,top_text,bottom_text,score,word_id')
        .order('score', { ascending: false, nullsFirst: false })
        .limit(60);

      if (!view.error && view.data && view.data.length) {
        base = view.data as unknown as Row[];
      } else {
        // 2) Fallback to plain memes (no score), newest first
        const plain = await supabase
          .from('memes')
          .select('id,image_url,top_text,bottom_text,word_id')
          .order('created_at', { ascending: false })
          .limit(60);
        if (plain.error) {
          setErr(plain.error.message);
          setLoading(false);
          return;
        }
        base = (plain.data ?? []) as unknown as Row[];
      }

      // Attach word info
      if (base.length) {
        const ids = Array.from(new Set(base.map(r => r.word_id)));
        const { data: words } = await supabase
          .from('words')
          .select('id,hanzi,pinyin,meaning,hsk_level')
          .in('id', ids);
        const map = new Map((words ?? []).map(w => [w.id, w]));
        base = base.map(r => ({ ...r, word: map.get(r.word_id) as any }));
      }

      setRows(base);
      setLoading(false);
    })();
  }, []);

  return (
    <main className="max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-3">
        <h1 className="text-2xl font-semibold">Feed</h1>
        <Link href="/create" className="ml-auto underline text-sm">+ Create</Link>
      </div>

      {loading && <div>Loading…</div>}
      {err && <div className="text-red-600 text-sm mb-3">{err}</div>}

      {!loading && rows.length === 0 && (
        <div className="text-sm opacity-70">No mems yet. Create one to get the feed started.</div>
      )}

      <div className="grid md:grid-cols-3 gap-3">
        {rows.map(m => (
          <Link key={m.id} href={`/m/${m.id}`} className="border rounded overflow-hidden bg-white hover:bg-neutral-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.image_url} alt="" className="w-full h-48 object-cover" />
            <div className="p-2">
              {m.word && (
                <div className="text-sm font-medium">
                  {m.word.hanzi} <span className="opacity-70">({m.word.pinyin})</span>
                </div>
              )}
              {(m.top_text || m.bottom_text) && (
                <div className="text-xs opacity-70 mt-1">
                  {(m.top_text ?? '')}{m.top_text && m.bottom_text ? ' / ' : ''}{m.bottom_text ?? ''}
                </div>
              )}
              <div className="text-xs opacity-60 mt-1">👍 {m.score ?? 0}</div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}

