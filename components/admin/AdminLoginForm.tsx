"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  demoLogin,
  ensureLocalStores,
  getStoreBySlug,
  mergeRemoteStore,
  seedStoreIdForSlug,
} from "@/lib/demo-db";
import { pullStoreState } from "@/lib/orders-sync";
import type { StoreSnapshot } from "@/lib/remote-store";
import { FieldNotice } from "@/components/ui/Notice";
import { PasswordField } from "@/components/ui/PasswordField";

export function AdminLoginForm({ storeSlug }: { storeSlug: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [storeName, setStoreName] = useState(storeSlug);

  useEffect(() => {
    ensureLocalStores();
    const local = getStoreBySlug(storeSlug);
    if (local?.name) setStoreName(local.name);
    const seedId = seedStoreIdForSlug(storeSlug) ?? local?.id;
    if (!seedId) return;
    void pullStoreState(seedId).then(() => {
      const next = getStoreBySlug(storeSlug);
      if (next?.name) setStoreName(next.name);
    });
  }, [storeSlug]);

  async function hydrateAfterLogin(storeId?: string | null, snapshot?: StoreSnapshot | null) {
    ensureLocalStores();
    if (snapshot?.stores?.length) mergeRemoteStore(snapshot);
    const ids = new Set<string>();
    if (storeId) ids.add(storeId);
    const local = getStoreBySlug(storeSlug);
    if (local?.id) ids.add(local.id);
    const seedId = seedStoreIdForSlug(storeSlug);
    if (seedId) ids.add(seedId);
    for (const id of ids) {
      try {
        await pullStoreState(id);
      } catch {
        // ignore
      }
    }
    ensureLocalStores();
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    ensureLocalStores();
    const store = getStoreBySlug(storeSlug);

    try {
      const response = await fetch("/api/auth/store-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
          // Só valida loja se já conhecemos o id local; senão o servidor autentica pelo e-mail.
          storeId: store?.id,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        session?: { storeId?: string };
      };

      if (response.ok) {
        let snapshot: StoreSnapshot | null = null;
        try {
          const me = await fetch("/api/auth/session", { credentials: "include" });
          if (me.ok) {
            const sessionData = (await me.json()) as { snapshot?: StoreSnapshot | null };
            snapshot = sessionData.snapshot ?? null;
          }
        } catch {
          // ignore
        }
        await hydrateAfterLogin(data.session?.storeId, snapshot);
        router.push(`/${storeSlug}/admin`);
        router.refresh();
        return;
      }

      if (response.status === 403) {
        // Id local pode estar desatualizado — tenta login sem amarrar storeId.
        const retry = await fetch("/api/auth/store-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            email: email.trim(),
            password: password.trim(),
          }),
        });
        const retryData = (await retry.json()) as {
          error?: string;
          session?: { storeId?: string };
        };
        if (retry.ok) {
          await hydrateAfterLogin(retryData.session?.storeId);
          router.push(`/${storeSlug}/admin`);
          router.refresh();
          return;
        }
        setError(data.error || "Este usuário não pertence a esta loja.");
        return;
      }

      const session = demoLogin(email, password);
      if (!session || (session.role !== "admin" && session.role !== "master")) {
        setError(data.error || "E-mail ou senha inválidos.");
        return;
      }
      if (session.role === "admin" && store && session.storeId !== store.id) {
        setError("Este usuário não pertence a esta loja.");
        return;
      }
      await hydrateAfterLogin(session.storeId);
      router.push(`/${storeSlug}/admin`);
      router.refresh();
    } catch {
      const session = demoLogin(email, password);
      if (!session) {
        setError("E-mail ou senha inválidos.");
        setPending(false);
        return;
      }
      await hydrateAfterLogin(session.storeId);
      router.push(`/${storeSlug}/admin`);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-md mx-auto mt-16 bg-white p-6 rounded-2xl border space-y-4"
    >
      <h1 className="text-xl font-black">Painel da Loja</h1>
      <p className="text-sm text-gray-500">
        {storeName} · entre com o e-mail do atendente.
      </p>
      <FieldNotice message={error || null} />
      <label className="block text-xs font-bold">
        E-mail
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-1 w-full border rounded-lg p-2 text-sm"
          autoComplete="username"
          required
        />
      </label>
      <label className="block text-xs font-bold">
        Senha
        <div className="mt-1">
          <PasswordField
            value={password}
            onChange={setPassword}
            reveal={showPassword}
            onRevealChange={setShowPassword}
            autoComplete="current-password"
            required
          />
        </div>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="w-full bg-slate-900 text-white font-bold py-2.5 rounded-xl disabled:opacity-60"
      >
        {pending ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
