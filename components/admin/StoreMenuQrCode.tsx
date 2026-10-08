"use client";

import { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Download } from "lucide-react";
import { storeMenuUrl, storeShareUrl } from "@/lib/site";

export function StoreMenuQrCode({
  storeSlug,
  storeName,
}: {
  storeSlug: string;
  storeName: string;
}) {
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const url = storeMenuUrl(storeSlug);
  const shareUrl = storeShareUrl(storeSlug);

  function copyLink() {
    void navigator.clipboard?.writeText(shareUrl);
  }

  function downloadPng() {
    const canvas = canvasWrapRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `qr-${storeSlug}-cardapio.png`;
    link.click();
  }

  return (
    <div className="rounded-xl border bg-white p-4 space-y-3">
      <div>
        <p className="text-sm font-black text-slate-900">QR Code do cardápio</p>
        <p className="text-xs text-gray-500 mt-0.5">
          Para panfletos, embalagens e mesa. Abre o delivery de {storeName}.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div
          ref={canvasWrapRef}
          className="mx-auto sm:mx-0 rounded-xl border bg-white p-3 shrink-0"
        >
          <QRCodeCanvas
            value={url}
            size={180}
            level="M"
            includeMargin
            bgColor="#ffffff"
            fgColor="#0f172a"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">
            Link para WhatsApp
          </p>
          <p className="text-xs font-mono break-all text-slate-800 bg-slate-50 border rounded-lg px-2.5 py-2">
            {shareUrl}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadPng}
              className="inline-flex items-center gap-1.5 bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-lg"
            >
              <Download className="size-3.5" />
              Baixar QR Code (PNG)
            </button>
            <button
              type="button"
              onClick={copyLink}
              className="text-xs font-bold border px-3 py-2 rounded-lg"
            >
              Copiar link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
