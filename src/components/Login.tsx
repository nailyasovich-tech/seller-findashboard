"use client";

import { useState } from "react";
import { supabase } from "@/lib/store";

export default function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const { error } = await supabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) setError(error.message);
    else setSent(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-lg font-semibold">Вход в финдашборд</h1>
        {sent ? (
          <p className="text-sm text-slate-600">Ссылка для входа отправлена на {email}. Откройте письмо и перейдите по ссылке.</p>
        ) : (
          <>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
            <button className="w-full rounded-md bg-slate-900 px-3 py-2 text-white hover:bg-slate-700">
              Получить ссылку для входа
            </button>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </>
        )}
      </form>
    </div>
  );
}
