"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FieldNotice } from "@/components/ui/Notice";
import { PasswordField } from "@/components/ui/PasswordField";

export function AdminResetPasswordForm({ storeSlug }: { storeSlug: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const token = search.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("A senha e a confirmação não são iguais.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Não deu para salvar a senha.");
        return;
      }
      router.push(`/${storeSlug}/admin/login`);
    } catch {
      setError("Não deu para salvar a senha.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-md mx-auto mt-16 bg-white p-6 rounded-2xl border space-y-4"
    >
      <h1 className="text-xl font-black">Nova senha do painel</h1>
      <p className="text-sm text-gray-500">Escolha uma senha nova para entrar no admin.</p>
      <FieldNotice message={error || (!token ? "Este link está incompleto." : null)} />
      <label className="block text-xs font-bold">
        Nova senha
        <div className="mt-1">
          <PasswordField
            value={password}
            onChange={setPassword}
            reveal={showPassword}
            onRevealChange={setShowPassword}
            autoComplete="new-password"
            required
          />
        </div>
      </label>
      <label className="block text-xs font-bold">
        Confirmar senha
        <div className="mt-1">
          <PasswordField
            value={confirm}
            onChange={setConfirm}
            reveal={showPassword}
            onRevealChange={setShowPassword}
            autoComplete="new-password"
            required
          />
        </div>
      </label>
      <button
        type="submit"
        disabled={pending || !token}
        className="w-full bg-slate-900 text-white font-bold py-2.5 rounded-xl disabled:opacity-60"
      >
        {pending ? "Salvando..." : "Salvar senha"}
      </button>
      <Link href={`/${storeSlug}/admin/login`} className="block text-center text-sm underline">
        Voltar ao login
      </Link>
    </form>
  );
}
