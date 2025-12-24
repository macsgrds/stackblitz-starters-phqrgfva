// app/login/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase-browser';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  // NEW: let users paste the email link directly in this tab
  const [pastedLink, setPastedLink] = useState('');

  async function refreshUser() {
    const { data } = await supabase.auth.getUser();
    setUserEmail(data.user?.email ?? null);
  }

  useEffect(() => {
    // initial check
    refreshUser().finally(() => setChecking(false));

    // auto-handle magic link if the user actually landed here via the email link
    // (works if the link opened in this SAME origin)
    const url = new URL(window.location.href);
    const token = url.searchParams.get('token');      // e.g. ?token=...&type=magiclink
    const type  = url.searchParams.get('type');
    if (type === 'magiclink' && token) {
      verifyMagicLinkToken(token);
    }

    // live updates on session change
    const { data: sub } = supabase.auth.onAuthStateChange(() => { refreshUser(); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const sendMagicLink = async () => {
    setMsg(null); setErr(null);
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });

    if (error) setErr(error.message);
    else setMsg('Email sent. Copy the link from the email and paste it below (into this page), or open it in this same tab.');
  };

  // NEW: verify a pasted magic-link URL (no new tabs)
  const verifyPastedLink = async () => {
    try {
      setMsg(null); setErr(null);
      const u = new URL(pastedLink.trim());
      const token = u.searchParams.get('token');
      const type  = u.searchParams.get('type');
      if (type !== 'magiclink' || !token) {
        setErr('That doesn’t look like a valid magic-link URL.');
        return;
      }
      await verifyMagicLinkToken(token);
    } catch {
      setErr('Please paste the full link from the email.');
    }
  };

  async function verifyMagicLinkToken(token: string) {
    // Supabase expects token_hash for magic links; the email param is "token" which is the same value to pass
    const { error } = await supabase.auth.verifyOtp({
      type: 'magiclink',
      token_hash: token,
    });
    if (error) {
      setErr(error.message);
    } else {
      setMsg('Logged in!');
      await refreshUser();
      // optional: clean the URL params if any
      const clean = new URL(window.location.href);
      clean.search = '';
      window.history.replaceState({}, '', clean.toString());
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut();
    setUserEmail(null);
    setMsg('Signed out.');
  };

  return (
    <main className="p-6 max-w-md mx-auto">
      <h1 className="text-2xl font-semibold mb-4">Log in</h1>

      {checking ? (
        <p className="mb-3 opacity-70">Checking session…</p>
      ) : userEmail ? (
        <p className="mb-3">You are logged in as <b>{userEmail}</b></p>
      ) : (
        <p className="mb-3 opacity-70">Not logged in.</p>
      )}

      {/* Step 1: request the email */}
      <label className="block text-sm font-medium mb-1">Email</label>
      <input
        className="border rounded p-2 w-full mb-2"
        placeholder="you@example.com"
        value={email}
        onChange={e => setEmail(e.target.value)}
      />
      <button className="bg-black text-white px-4 py-2 rounded" onClick={sendMagicLink}>
        Send magic link
      </button>

      {/* Step 2: paste the link from your inbox (stays in this tab) */}
      <div className="mt-5">
        <label className="block text-sm font-medium mb-1">Paste the magic link URL from your email</label>
        <input
          className="border rounded p-2 w-full mb-2"
          placeholder="https://...supabase.co/auth/v1/verify?token=...&type=magiclink&redirect_to=..."
          value={pastedLink}
          onChange={e => setPastedLink(e.target.value)}
        />
        <button className="px-4 py-2 rounded border" onClick={verifyPastedLink}>
          Verify pasted link
        </button>
      </div>

      <button className="mt-4 px-3 py-2 rounded border" onClick={signOut}>
        Sign out
      </button>

      {msg && <p className="mt-3 text-green-700">{msg}</p>}
      {err && <p className="mt-3 text-red-600">Error: {err}</p>}
    </main>
  );
}
