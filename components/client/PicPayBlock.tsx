"use client";

import { useEffect, useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { picpayPayUrl, picpayUsername } from "@/lib/picpay";

export function PicPayBlock({
  user,
  amount,
  paymentUrl,
  qr,
}: {
  user?: string;
  amount: number;
  paymentUrl?: string | null;
  qr?: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const username = picpayUsername(user ?? "");
  const payUrl = paymentUrl || picpayPayUrl(user ?? "", amount);
  const qrSrc = qr
    ? qr.startsWith("data:")
      ? qr
      : `data:image/png;base64,${qr}`
    : payUrl
      ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(payUrl)}`
      : "";

  useEffect(() => {
    setCopied(false);
  }, [user, amount]);

  async function copyUser() {
    await navigator.clipboard.writeText(username);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  if (!payUrl) return null;

  return (
    <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-left space-y-3">
      <div className="font-bold text-sm text-slate-900">Pagar no PicPay</div>
      <div className="flex flex-col items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrSrc}
          alt="QR Code PicPay"
          width={180}
          height={180}
          className="bg-white rounded-lg border p-2"
        />
        <p className="text-xs text-gray-500">
          Valor: <strong>{formatCurrency(amount)}</strong>
        </p>
      </div>
      {username ? (
        <>
          <p className="text-sm text-slate-700">
            Usuário da loja: <strong>@{username}</strong>
          </p>
          <button
            type="button"
            onClick={copyUser}
            className="w-full bg-white border font-bold text-xs py-2 rounded-lg inline-flex items-center justify-center gap-2"
          >
            <Copy className="size-4" />
            {copied ? "Usuário copiado!" : "Copiar usuário PicPay"}
          </button>
        </>
      ) : null}
      <a
        href={payUrl}
        target="_blank"
        rel="noreferrer"
        className="w-full bg-[#21C25E] hover:bg-[#1aa850] text-white font-bold text-xs py-2.5 rounded-lg inline-flex items-center justify-center gap-2"
      >
        <ExternalLink className="size-4" />
        Abrir PicPay e pagar
      </a>
    </div>
  );
}
