'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase-browser';
import Link from 'next/link';

export default function ModerationPage() {
  const [me, setMe] = useState<{ id:string|null; email:string|null }>({ id:null, email:null });
  const [isAdmin, setIsAdmin] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string|null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true); setErr(null);
      const { data: auth } = await supabase.auth.getUser();
      setMe({ id: auth.user?.id ?? null, email: auth.user?.email ?? null });
      if (auth.user?.id) {
        const { data: adm } = await supabase.from('admins').select('user_id').eq('user_id', auth.user.id).maybeSingle();
        setIsAdmin(!!adm);
      }

      // list latest reports
      const { data, error } = await supabase
        .from('meme_reports')
        .select('id, meme_id, reason, created_at, user_id')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) { setErr(error.message); setLoading(false); return; }

      // attach meme + word info
      const enriched: any[] = [];
      for (const r of (data ?? [])) {
        const m = await supabase
          .from('memes_with_author')
          .select('id,image_url,caption,hidden,starter,vote_count,word_id,author_name')
          .eq('id', r.meme_id)
          .maybeSingle();
        if (m.error || !m.data) continue;
        const w = await supabase
          .from('words')
          .select('id,hanzi,pinyin,meaning')
          .eq('id', m.data.word_id)
          .maybeSingle();
        enriched.push({ report: r, meme: m.data, word: w.data });
      }
      setRows(enriched);
      setLoading(false);
    })();
  }, []);

  const toggleHide = async (memeId:number, hidden:boolean) => {
    if (!isAdmin) return;
    const { error } = await supabase.from('memes').update({ hidden: !hidden }).eq('id', memeId);
    if (!error) setRows(prev => prev.map(x => x.meme.id === memeId ? ({ ...x, meme: { ...x.meme, hidden: !hidden }}) : x));
  };

  if (loading) return <main className="p-6">Loading…</main>;
  if (!isAdmin) return <main className="p-6">Admin only.</main>;
  if (err) return <main className="p-6 text-red-600">Error: {err}</main>;

  return (
    <main className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-semibold mb-4">Moderation queue</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {rows.map(({ report, meme, word }) => (
          <div key={report.id} className="border rounded bg-white overflow-hidden">
            <div className="p-3 border-b text-xs opacity-70">
              Report #{report.id} • {new Date(report.created_at).toLocaleString()}
              {report.reason && <div className="mt-1">Reason: {report.reason}</div>}
            </div>
            <img src={meme.image_url} alt={meme.caption || 'meme'} className="w-full aspect-square object-cover" />
            <div className="p-3 text-sm">
              <div className="font-medium">{word?.hanzi} · {word?.pinyin}</div>
              <div className="opacity-70">{word?.meaning}</div>
              <div className="mt-2">{meme.caption}</div>
              <div className="text-[11px] opacity-60 mt-1">👍 {meme.vote_count} {meme.starter ? ' • ⭐ Starter' : ''}</div>
              <div className="mt-3 flex gap-2 text-sm">
                <Link className="underline" href={`/word/${word?.id}/mems`}>Open word</Link>
                <button className="px-2 py-1 border rounded ml-auto" onClick={() => toggleHide(meme.id, meme.hidden)}>
                  {meme.hidden ? 'Unhide' : 'Hide'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
