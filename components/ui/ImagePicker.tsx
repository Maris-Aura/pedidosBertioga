"use client";

import { useRef, useState } from "react";
import { fileToImageBlob } from "@/lib/image";
import { ImagePlus, Trash2 } from "lucide-react";

export function ImagePicker({
  value,
  onChange,
  label,
  kind = "photo",
  objectPosition,
  storeId,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  kind?: "logo" | "photo" | "cover";
  objectPosition?: string;
  /** Com storeId, a foto sobe para o Storage (URL) em vez de Base64 no JSON. */
  storeId?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showLink, setShowLink] = useState(Boolean(value) && !value.startsWith("data:"));

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const maxSize = kind === "logo" ? 400 : kind === "cover" ? 1000 : 720;
      const blob = await fileToImageBlob(file, {
        maxSize,
        quality: kind === "logo" ? 0.75 : 0.68,
        forceJpeg: true,
      });

      if (storeId) {
        const body = new FormData();
        body.set("storeId", storeId);
        body.set("kind", kind === "photo" ? "product" : kind);
        body.set("file", blob, `${kind}.jpg`);
        const response = await fetch("/api/uploads/image", {
          method: "POST",
          credentials: "include",
          body,
        });
        const payload = (await response.json().catch(() => null)) as
          | { url?: string; error?: string }
          | null;
        if (!response.ok || !payload?.url) {
          throw new Error(payload?.error || "Não foi possível enviar a foto.");
        }
        onChange(payload.url);
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
        reader.readAsDataURL(blob);
      });
      onChange(dataUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível converter a foto.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2 md:col-span-2">
      <div className="text-xs font-bold">{label}</div>
      <div className="flex items-start gap-3">
        <div
          className={`rounded-xl border bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center ${
            kind === "cover" ? "w-28 h-16" : "size-16"
          }`}
        >
          {value ? (
            <img
              src={value}
              alt=""
              className="size-full object-cover"
              style={objectPosition ? { objectPosition } : undefined}
            />
          ) : (
            <ImagePlus className="size-5 text-gray-400" />
          )}
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              void onFile(event.target.files?.[0]);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="text-xs font-bold bg-slate-900 text-white px-3 py-2 rounded-lg disabled:opacity-60"
            >
              {busy ? "Enviando..." : "Escolher foto"}
            </button>
            {value ? (
              <button
                type="button"
                onClick={() => onChange("")}
                className="text-xs font-bold text-red-600 inline-flex items-center gap-1"
              >
                <Trash2 className="size-3.5" />
                Remover
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowLink((current) => !current)}
              className="text-xs font-bold text-slate-600"
            >
              {showLink ? "Ocultar link" : "Ou colar um link"}
            </button>
          </div>
          <p className="text-[11px] text-gray-500">
            {storeId
              ? "A foto é compactada e salva à parte (não pesa o cardápio a cada atualização)."
              : "A foto é compactada antes de salvar."}
          </p>
          {error ? <p className="text-[11px] text-red-600 font-bold">{error}</p> : null}
        </div>
      </div>
      {showLink ? (
        <input
          value={value.startsWith("data:") ? "" : value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://... (opcional)"
          className="w-full border rounded-lg p-2 text-sm"
        />
      ) : null}
    </div>
  );
}
