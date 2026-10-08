"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createCardToken,
  getInstallments,
  getIssuers,
  getPaymentMethods,
  initMercadoPago,
} from "@mercadopago/sdk-react";
import { MercadoPagoInstance } from "@mercadopago/sdk-react/esm/mercadoPago/initMercadoPago";
import { Loader2 } from "lucide-react";
import type { Field } from "@mercadopago/sdk-react/esm/secureFields/util/types";
import type { OrderWithDetails } from "@/lib/types";
import { MercadoPagoMark } from "@/components/ui/MercadoPagoMark";

const FIELD_STYLE = {
  fontSize: "16px",
  height: "48px",
  color: "#0f172a",
  placeholderColor: "#94a3b8",
};

type CardSetting = {
  bin?: { pattern?: string; exclusion_pattern?: string };
  card_number?: { length?: number; validation?: string };
  security_code?: { length?: number; mode?: string };
};

function readBin(arg: unknown): string {
  if (typeof arg === "string" || typeof arg === "number") {
    return String(arg).replace(/\D/g, "");
  }
  if (arg && typeof arg === "object") {
    const bin = (arg as { bin?: unknown }).bin;
    if (typeof bin === "string" || typeof bin === "number") return String(bin).replace(/\D/g, "");
  }
  return "";
}

function guessBrand(bin: string): string {
  if (bin.startsWith("34") || bin.startsWith("37")) return "amex";
  if (bin.startsWith("4")) return "visa";
  if (bin.startsWith("5") || bin.startsWith("2")) return "master";
  if (bin.startsWith("606282") || bin.startsWith("3841")) return "hipercard";
  if (bin.startsWith("6")) return "elo";
  return "";
}

function lengthForBrand(methodId: string, fromSettings?: number): number {
  if (methodId === "amex") return 15;
  if (
    methodId === "visa" ||
    methodId === "master" ||
    methodId === "debvisa" ||
    methodId === "debmaster" ||
    methodId === "hipercard"
  ) {
    return 16;
  }
  if (fromSettings && fromSettings >= 13 && fromSettings <= 19) return fromSettings;
  return 16;
}

function normalizeSettings(raw: unknown): CardSetting[] {
  if (Array.isArray(raw)) return raw.filter(Boolean) as CardSetting[];
  if (raw && typeof raw === "object" && "card_number" in (raw as object)) {
    return [raw as CardSetting];
  }
  return [];
}

function matchSetting(settings: CardSetting[], bin: string): CardSetting | undefined {
  const matched = settings.find((item) => {
    const pattern = item.bin?.pattern;
    const exclusion = item.bin?.exclusion_pattern;
    try {
      if (pattern && !new RegExp(pattern).test(bin)) return false;
      if (exclusion && new RegExp(exclusion).test(bin)) return false;
      return Boolean(pattern || item.card_number);
    } catch {
      return false;
    }
  });
  return matched ?? settings[0];
}

function tokenFailMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const lower = raw.toLowerCase();
  if (
    lower.includes("invalid_length") ||
    lower.includes("completo") ||
    lower.includes("cardnumber") ||
    lower.includes("card_number")
  ) {
    return "O Mercado Pago ainda pedia mais dígitos. Digite o número de novo e pague, ou use o Mercado Pago.";
  }
  return "Não deu para pagar com esse cartão. Tente outro, use Pix ou pague no Mercado Pago.";
}

export function MercadoPagoCardBrick({
  publicKey,
  amount,
  email,
  orderId,
  documentNumber,
  onPaid,
  onError,
}: {
  publicKey: string;
  amount: number;
  email: string;
  orderId: string;
  documentNumber?: string;
  onPaid: (order: OrderWithDetails) => void;
  onError: (message: string) => void;
}) {
  const [sdkReady, setSdkReady] = useState(false);
  const [readyFields, setReadyFields] = useState<Record<string, boolean>>({});
  const [fieldsFailed, setFieldsFailed] = useState(false);
  const [holderName, setHolderName] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [issuerId, setIssuerId] = useState("");
  const [installments, setInstallments] = useState(1);
  const [payerCosts, setPayerCosts] = useState<{ installments: number; recommended_message: string }[]>(
    [],
  );
  const [paying, setPaying] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<{ url: string; creq: string } | null>(null);
  const onPaidRef = useRef(onPaid);
  const onErrorRef = useRef(onError);
  const amountRef = useRef(amount);
  const cardFieldRef = useRef<Field | null>(null);
  const cvvFieldRef = useRef<Field | null>(null);
  const paymentMethodRef = useRef("");
  const loadBrandRef = useRef<(bin: string, applyCardLength: boolean) => Promise<void>>(async () => undefined);
  const applyLengthRef = useRef<(methodId: string, setting?: CardSetting) => void>(() => undefined);
  onPaidRef.current = onPaid;
  onErrorRef.current = onError;
  amountRef.current = amount;

  const fieldsReady = Boolean(
    readyFields.cardNumber && readyFields.expirationDate && readyFields.securityCode,
  );

  const applyLength = useCallback((methodId: string, setting?: CardSetting) => {
    const cardLength = lengthForBrand(methodId, setting?.card_number?.length);
    const cvvLength = setting?.security_code?.length || (methodId === "amex" ? 4 : 3);
    const validation = setting?.card_number?.validation === "none" ? "none" : "standard";
    cardFieldRef.current?.update({
      settings: { length: cardLength, validation },
    });
    cvvFieldRef.current?.update({
      settings: {
        mode: setting?.security_code?.mode === "optional" ? "optional" : "mandatory",
        length: cvvLength,
      },
    });
  }, []);

  const loadBrand = useCallback(
    async (bin: string, applyCardLength: boolean) => {
      try {
        const methods = await getPaymentMethods({ bin: bin.slice(0, 8) });
        const method = methods?.results?.[0];
        if (!method?.id) return;
        const setting = matchSetting(normalizeSettings(method.settings), bin);
        paymentMethodRef.current = method.id;
        setPaymentMethodId(method.id);
        if (applyCardLength) applyLength(method.id, setting);
        const issuers = await getIssuers({ paymentMethodId: method.id, bin });
        setIssuerId(String(issuers?.[0]?.id ?? method.issuer?.id ?? ""));
        const plans = await getInstallments({
          amount: String(amountRef.current),
          bin,
          locale: "pt-BR",
        });
        const costs = plans?.[0]?.payer_costs ?? [];
        setPayerCosts(
          costs.map((item) => ({
            installments: item.installments,
            recommended_message: item.recommended_message,
          })),
        );
        setInstallments(1);
      } catch {
        /* tenta de novo na hora de pagar */
      }
    },
    [applyLength],
  );
  applyLengthRef.current = applyLength;
  loadBrandRef.current = loadBrand;

  useEffect(() => {
    if (!publicKey) return;
    initMercadoPago(publicKey, { locale: "pt-BR" });
    setSdkReady(true);
  }, [publicKey]);

  useEffect(() => {
    if (!sdkReady) return;
    let cancelled = false;
    const mounted: Field[] = [];

    void (async () => {
      const mp = await MercadoPagoInstance.getInstance();
      if (!mp || cancelled) return;

      const card = mp.fields.create("cardNumber", {
        placeholder: "Número do cartão",
        style: FIELD_STYLE,
        enableLuhnValidation: true,
      });
      const expiration = mp.fields.create("expirationDate", {
        placeholder: "MM/AA",
        mode: "short",
        style: FIELD_STYLE,
      });
      const cvv = mp.fields.create("securityCode", {
        placeholder: "CVV",
        style: FIELD_STYLE,
      });

      cardFieldRef.current = card;
      cvvFieldRef.current = cvv;
      mounted.push(card, expiration, cvv);

      card.mount("pb-mp-card-number");
      expiration.mount("pb-mp-card-exp");
      cvv.mount("pb-mp-card-cvv");

      card.on("ready", () => {
        if (!cancelled) setReadyFields((prev) => ({ ...prev, cardNumber: true }));
      });
      expiration.on("ready", () => {
        if (!cancelled) setReadyFields((prev) => ({ ...prev, expirationDate: true }));
      });
      cvv.on("ready", () => {
        if (!cancelled) setReadyFields((prev) => ({ ...prev, securityCode: true }));
      });
      card.on("binChange", (arg) => {
        const bin = readBin(arg);
        if (bin.length < 6) return;
        void loadBrandRef.current(bin, bin.length >= 8);
      });
      card.on("validityChange", (arg) => {
        const messages = (arg as { errorMessages?: { cause?: string }[] }).errorMessages ?? [];
        const incomplete = messages.some((item) => item.cause === "invalid_length");
        const methodId = paymentMethodRef.current;
        if (incomplete && methodId) applyLengthRef.current(methodId);
      });
    })();

    return () => {
      cancelled = true;
      mounted.forEach((field) => {
        try {
          field.unmount();
        } catch {
          /* já desmontado */
        }
      });
      cardFieldRef.current = null;
      cvvFieldRef.current = null;
    };
  }, [sdkReady, publicKey]);

  useEffect(() => {
    if (!sdkReady || fieldsReady || fieldsFailed) return;
    const timer = window.setTimeout(() => {
      setFieldsFailed(true);
      const message =
        "Não deu para abrir o cartão nesta página. Pague no Pix (app do seu banco) ou na entrega.";
      setLocalError(message);
      onErrorRef.current(message);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [sdkReady, fieldsReady, fieldsFailed]);

  useEffect(() => {
    if (!challenge) return;
    const iframe = document.getElementById("pb-mp-3ds") as HTMLIFrameElement | null;
    const frameWindow = iframe?.contentWindow;
    if (frameWindow) {
      try {
        const doc = frameWindow.document;
        const form = doc.createElement("form");
        form.method = "post";
        form.action = challenge.url;
        const field = doc.createElement("input");
        field.type = "hidden";
        field.name = "creq";
        field.value = challenge.creq;
        form.appendChild(field);
        doc.body.appendChild(form);
        form.submit();
      } catch {
        /* o banco abre o desafio no iframe */
      }
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(`/api/payments/status?orderId=${encodeURIComponent(orderId)}`);
        const data = (await response.json()) as { paymentStatus?: string; order?: OrderWithDetails };
        if (cancelled) return;
        if (data.paymentStatus === "paid" && data.order) {
          setChallenge(null);
          onPaidRef.current(data.order);
          return;
        }
        if (data.paymentStatus === "expired") {
          setChallenge(null);
          const message = "A confirmação do banco não foi aprovada. Tente Pix ou Mercado Pago.";
          setLocalError(message);
          onErrorRef.current(message);
        }
      } catch {
        /* tenta de novo */
      }
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.status === "COMPLETE") void poll();
    };
    window.addEventListener("message", onMessage);
    const timer = window.setInterval(() => void poll(), 3000);
    void poll();
    return () => {
      cancelled = true;
      window.removeEventListener("message", onMessage);
      window.clearInterval(timer);
    };
  }, [challenge, orderId]);

  async function pay() {
    setLocalError(null);
    const name = holderName.trim();
    const document = (documentNumber ?? "").replace(/\D/g, "");
    if (!name) {
      setLocalError("Informe o nome impresso no cartão.");
      return;
    }
    if (document.length !== 11) {
      setLocalError("CPF do pagamento está incompleto. Volte e informe o CPF.");
      return;
    }
    setPaying(true);
    try {
      const known = paymentMethodId || paymentMethodRef.current;
      if (known) applyLength(known);
      else applyLength("visa");
      let token;
      try {
        token = await createCardToken({
          cardholderName: name,
          identificationType: "CPF",
          identificationNumber: document,
        });
      } catch (error) {
        setLocalError(tokenFailMessage(error));
        setPaying(false);
        return;
      }
      if (!token?.id) {
        throw new Error("Não gerou o token do cartão.");
      }
      const bin = token.first_six_digits || "";
      let methodId = known;
      let issuer = issuerId;
      if (!methodId && bin) {
        const methods = await getPaymentMethods({ bin });
        const method = methods?.results?.[0];
        methodId = method?.id ?? "";
        if (methodId) {
          const issuers = await getIssuers({ paymentMethodId: methodId, bin });
          issuer = String(issuers?.[0]?.id ?? method?.issuer?.id ?? "");
        }
      }
      if (!methodId && bin) methodId = guessBrand(bin);
      if (!methodId) {
        setLocalError("Não identificamos a bandeira do cartão. Tente de novo ou pague no Mercado Pago.");
        setPaying(false);
        return;
      }
      const response = await fetch("/api/payments/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          token: token.id,
          paymentMethodId: methodId,
          installments,
          issuerId: issuer,
          email: email.trim() || undefined,
          identification: { type: "CPF", number: document },
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        order?: OrderWithDetails;
        challenge?: { url: string; creq: string };
      };
      if (payload.challenge) {
        setChallenge(payload.challenge);
        return;
      }
      if (!response.ok || !payload.order || payload.order.payment_status !== "paid") {
        const message = payload.error || "O banco não aprovou este cartão.";
        setLocalError(message);
        onErrorRef.current(message);
        return;
      }
      onPaidRef.current(payload.order);
    } catch (error) {
      const message = tokenFailMessage(error);
      setLocalError(message);
      onErrorRef.current(message);
    } finally {
      setPaying(false);
    }
  }

  if (fieldsFailed) {
    return <MercadoPagoAppFallback orderId={orderId} />;
  }

  return (
    <div className="space-y-3">
      <style>{`
        #pb-mp-card-number,
        #pb-mp-card-exp,
        #pb-mp-card-cvv {
          min-height: 48px;
          width: 100%;
        }
        #pb-mp-card-number iframe,
        #pb-mp-card-exp iframe,
        #pb-mp-card-cvv iframe {
          width: 100% !important;
          height: 48px !important;
        }
      `}</style>
      {!fieldsReady ? (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-3">
          <Loader2 className="size-6 shrink-0 animate-spin text-amber-800" />
          <div>
            <p className="text-sm font-black text-amber-950">Carregando o cartão...</p>
            <p className="text-xs text-amber-900">
              Não feche a página. Os campos aparecem em alguns segundos.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <MercadoPagoMark size={20} />
          <p className="text-xs font-bold text-sky-800">
            Ambiente seguro. Digite o cartão abaixo.
          </p>
        </div>
      )}

      {challenge ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-3 space-y-2">
          <p className="text-sm font-bold text-sky-950">
            O banco pediu uma confirmação. Conclua abaixo para o pagamento
            passar.
          </p>
          <iframe
            id="pb-mp-3ds"
            title="Confirmação do banco"
            className="w-full min-h-[440px] rounded-lg border bg-white"
          />
        </div>
      ) : null}

      {sdkReady ? (
        <div className="space-y-3">
          <label className="block text-xs font-bold text-gray-700">
            Nome impresso no cartão
            <input
              value={holderName}
              onChange={(event) => setHolderName(event.target.value)}
              autoComplete="cc-name"
              className="mt-1 w-full border rounded-lg px-3 h-12 text-sm"
              placeholder="Como está no cartão"
            />
          </label>
          <label className="block text-xs font-bold text-gray-700">
            Número do cartão
            <div id="pb-mp-card-number" className="mt-1 border rounded-lg px-2 bg-white h-12" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-bold text-gray-700">
              Validade
              <div id="pb-mp-card-exp" className="mt-1 border rounded-lg px-2 bg-white h-12" />
            </label>
            <label className="block text-xs font-bold text-gray-700">
              CVV
              <div id="pb-mp-card-cvv" className="mt-1 border rounded-lg px-2 bg-white h-12" />
            </label>
          </div>
          {payerCosts.length > 1 ? (
            <label className="block text-xs font-bold text-gray-700">
              Parcelas
              <select
                value={installments}
                onChange={(event) => setInstallments(Number(event.target.value))}
                className="mt-1 w-full border rounded-lg p-2 text-sm h-12"
              >
                {payerCosts.map((cost) => (
                  <option key={cost.installments} value={cost.installments}>
                    {cost.recommended_message}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            type="button"
            disabled={paying || !fieldsReady}
            onClick={() => void pay()}
            className="w-full bg-slate-900 text-white font-black py-3 rounded-xl disabled:opacity-60"
          >
            {paying ? (
              <span className="inline-flex items-center justify-center gap-2">
                <Loader2 className="size-4 animate-spin" />
                Pagando...
              </span>
            ) : (
              "Pagar com cartão"
            )}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border bg-slate-50 px-3 py-6 justify-center">
          <Loader2 className="size-6 animate-spin text-slate-700" />
          <p className="text-sm font-bold text-slate-800">Preparando o pagamento...</p>
        </div>
      )}

      {localError ? <p className="text-sm font-bold text-red-600">{localError}</p> : null}
    </div>
  );
}

export function MercadoPagoAppFallback({
  orderId,
  variant = "error",
}: {
  orderId: string;
  variant?: "error" | "choice";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openApp() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/payments/preference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = (await response.json()) as { initPoint?: string; error?: string };
      if (!response.ok || !data.initPoint) {
        setError(data.error || "Não abriu o Mercado Pago.");
        return;
      }
      window.location.assign(data.initPoint);
    } catch {
      setError("Não abriu o Mercado Pago.");
    } finally {
      setBusy(false);
    }
  }

  if (variant === "choice") {
    return (
      <button
        type="button"
        onClick={() => void openApp()}
        disabled={busy}
        className="w-full bg-sky-700 text-white font-black py-3 rounded-xl disabled:opacity-60"
      >
        {busy ? "Abrindo..." : "Pagar agora"}
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        Se o pagamento não abrir ou falhar por falta de dados na carteira digital, volte e escolha Pix ou pagar na entrega.
      </p>
      <button
        type="button"
        onClick={() => void openApp()}
        disabled={busy}
        className="w-full bg-sky-700 text-white font-black py-3 rounded-xl disabled:opacity-60"
      >
        {busy ? "Abrindo..." : "Pagar agora no Mercado Pago"}
      </button>
      {error ? <p className="text-xs font-bold text-red-600">{error}</p> : null}
    </div>
  );
}
