"use client";

import { useEffect, useState } from "react";
import { Usb } from "lucide-react";
import {
  connectUsbPrinter,
  disconnectUsbPrinter,
  forgetUsbPrinter,
  reconnectUsbPrinter,
  subscribeUsbPrinter,
  usbPrinterConnected,
  usbPrinterRemembered,
  webSerialSupported,
} from "@/lib/usb-printer";

export function UsbPrinterConnectButton({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const [supported, setSupported] = useState(false);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSupported(webSerialSupported());
    setConnected(usbPrinterConnected());
    const unsub = subscribeUsbPrinter(() => setConnected(usbPrinterConnected()));
    if (usbPrinterRemembered() && webSerialSupported()) {
      void reconnectUsbPrinter().then((ok) => setConnected(ok));
    }
    return unsub;
  }, []);

  if (!supported) {
    return (
      <p
        className={`text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 ${className}`}
      >
        Impressão USB direta precisa do Chrome ou Edge no computador (Web Serial).
        No celular continue usando o som/notificação; a térmica USB é no PC da
        cozinha.
      </p>
    );
  }

  async function onConnect() {
    setBusy(true);
    setError(null);
    try {
      await connectUsbPrinter();
      setConnected(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não conectou a impressora.",
      );
      setConnected(false);
    } finally {
      setBusy(false);
    }
  }

  async function onDisconnect() {
    setBusy(true);
    setError(null);
    try {
      await disconnectUsbPrinter();
      setConnected(false);
    } finally {
      setBusy(false);
    }
  }

  async function onForget() {
    setBusy(true);
    setError(null);
    try {
      await forgetUsbPrinter();
      setConnected(false);
      setError(
        "Autorização limpa. Desconecte e reconecte o cabo USB, depois clique em Conectar de novo.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível limpar.");
    } finally {
      setBusy(false);
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void (connected ? onDisconnect() : onConnect())}
        className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg ${
          connected ? "bg-emerald-600 text-white" : "bg-slate-800 text-white"
        } ${className}`}
        title={error ?? undefined}
      >
        <Usb className="size-3.5" />
        {busy ? "..." : connected ? "USB ok" : "Conectar USB"}
      </button>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap gap-2 items-center">
        <button
          type="button"
          disabled={busy}
          onClick={() => void onConnect()}
          className="inline-flex items-center gap-2 bg-slate-900 text-white text-xs font-bold px-3 py-2.5 rounded-xl disabled:opacity-60"
        >
          <Usb className="size-4" />
          {busy ? "Abrindo..." : "Conectar Impressora USB"}
        </button>
        {connected ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDisconnect()}
            className="text-xs font-bold border px-3 py-2.5 rounded-xl"
          >
            Desconectar
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onForget()}
            className="text-xs font-bold border px-3 py-2.5 rounded-xl"
          >
            Limpar e escolher de novo
          </button>
        )}
        <span
          className={`text-[11px] font-bold ${
            connected ? "text-emerald-700" : "text-slate-500"
          }`}
        >
          {connected
            ? "Conectada — pedidos saem direto em ESC/POS (sem janela de impressão)"
            : usbPrinterRemembered()
              ? "Já autorizada — clique para reconectar se precisar"
              : "Prefira a porta COM da térmica, se aparecer na lista"}
        </span>
      </div>
      {error ? (
        <p className="text-xs font-bold text-red-600 leading-snug max-w-2xl">
          {error}
        </p>
      ) : null}
    </div>
  );
}
