"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { OrderWithDetails } from "@/lib/types";
import { MercadoPagoAppFallback } from "./MercadoPagoCardBrick";

export function CardWalletNotice({
  failed = false,
  onChooseOther,
}: {
  failed?: boolean;
  onChooseOther?: () => void;
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-3 space-y-2 text-left ${
        failed
          ? "border-red-300 bg-red-50"
          : "border-amber-300 bg-amber-50"
      }`}
    >
      <p className={`text-sm font-black ${failed ? "text-red-950" : "text-amber-950"}`}>
        {failed
          ? "Não deu para pagar com a carteira deste celular"
          : "Sem Google Pay, Mercado Pago ou PicPay?"}
      </p>
      <p className={`text-xs ${failed ? "text-red-900" : "text-amber-900"}`}>
        {failed
          ? "Não encontramos uma carteira pronta (Google Pay, Mercado Pago ou PicPay). Escolha Pix no app do banco ou pague na entrega."
          : "O site procura o que você tem no celular e prefere a carteira do Google. Sem Google Pay, Mercado Pago ou PicPay, use Pix ou pague na entrega."}
      </p>
      {onChooseOther ? (
        <button
          type="button"
          onClick={onChooseOther}
          className={`w-full text-sm font-black py-2.5 rounded-xl border ${
            failed
              ? "bg-white border-red-300 text-red-900"
              : "bg-white border-amber-300 text-amber-950"
          }`}
        >
          Escolher outra forma de pagamento
        </button>
      ) : null}
    </div>
  );
}

export function MercadoPagoPaySheet({
  orderId,
  onError,
  onChooseOther,
  highlightFailure = false,
  walletLabel = "Pagar agora no Mercado Pago",
}: {
  publicKey: string;
  amount: number;
  email: string;
  orderId: string;
  documentNumber?: string;
  onPaid: (order: OrderWithDetails) => void;
  onError: (message: string) => void;
  onChooseOther?: () => void;
  highlightFailure?: boolean;
  walletLabel?: string;
}) {
  const [initPoint, setInitPoint] = useState("");
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setFailed(false);
    void fetch("/api/payments/preference", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId }),
    })
      .then((response) => response.json())
      .then((data: { preferenceId?: string; initPoint?: string; error?: string }) => {
        if (cancelled) return;
        if (!data.initPoint) {
          setFailed(true);
          setBusy(false);
          onErrorRef.current(data.error || "Não abriu o pagamento.");
          return;
        }
        setInitPoint(data.initPoint);
        setBusy(false);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setBusy(false);
          onErrorRef.current("Não abriu o pagamento.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const showFailure = highlightFailure || failed;

  if (failed && !initPoint) {
    return (
      <div className="space-y-3">
        <CardWalletNotice failed onChooseOther={onChooseOther} />
        <MercadoPagoAppFallback orderId={orderId} />
      </div>
    );
  }

  if (busy || !initPoint) {
    return (
      <div className="flex items-center justify-center gap-2 text-sm text-slate-600 py-6">
        <Loader2 className="size-4 animate-spin" />
        Abrindo pagamento...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <CardWalletNotice failed={showFailure} onChooseOther={onChooseOther} />
      <button
        type="button"
        onClick={() => window.location.assign(initPoint)}
        className="w-full bg-sky-700 text-white font-black py-3 rounded-xl"
      >
        {showFailure ? `Tentar de novo: ${walletLabel}` : walletLabel}
      </button>
    </div>
  );
}
