"use client";

import { useEffect, useState } from "react";

const APP_READY_KEY = "pb-admin-app-ready";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function readAppReady() {
  try {
    return localStorage.getItem(APP_READY_KEY) === "1";
  } catch {
    return false;
  }
}

function markAppReady() {
  try {
    localStorage.setItem(APP_READY_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function AdminInstallButton({
  storeSlug,
  compact,
}: {
  storeSlug: string;
  compact?: boolean;
}) {
  const [promptEvent, setPromptEvent] = useState<InstallEvent | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hide = () => {
      markAppReady();
      setReady(true);
    };
    if (isStandalone() || readAppReady()) hide();

    const related = (
      navigator as Navigator & {
        getInstalledRelatedApps?: () => Promise<unknown[]>;
      }
    ).getInstalledRelatedApps;
    if (related) {
      void related()
        .then((apps) => {
          if (apps.length) hide();
        })
        .catch(() => undefined);
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", hide);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", hide);
    };
  }, []);

  async function installApp() {
    if (!promptEvent) return;
    setBusy(true);
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      markAppReady();
      setReady(true);
      setOpen(false);
    }
    setPromptEvent(null);
    setBusy(false);
  }

  function dismiss() {
    markAppReady();
    setReady(true);
    setOpen(false);
  }

  function openOwnWindow() {
    const url = `${window.location.origin}/${storeSlug}/admin`;
    window.open(url, "pb-cozinha", "width=1280,height=800,menubar=no,toolbar=no");
    markAppReady();
    setReady(true);
  }

  if (ready && !open) {
    if (compact) return null;
    return (
      <p className="text-[11px] text-gray-500">
        App da cozinha já usado neste computador.{" "}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="underline underline-offset-2"
        >
          Ver de novo
        </button>
      </p>
    );
  }

  return (
    <div className={compact ? "" : "space-y-1"}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          compact
            ? "text-[11px] font-medium text-slate-400 hover:text-white"
            : "text-xs font-semibold text-slate-600 underline underline-offset-2"
        }
      >
        {compact ? "App" : "Como fixar o app da cozinha"}
      </button>
      {open ? (
        <div className="fixed inset-0 z-[90] bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-black text-lg">Fixar a cozinha no computador</h2>
            <p className="text-sm text-gray-600">
              No Chrome, use <strong>Abrir no app</strong> na barra de endereço.
              Ou:
            </p>
            {promptEvent ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void installApp()}
                className="w-full bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-60"
              >
                Instalar agora
              </button>
            ) : null}
            <ol className="text-sm text-gray-700 space-y-2 list-decimal pl-5">
              <li>
                No <strong>Chrome</strong>: menu <strong>⋮</strong> →{" "}
                <strong>Salvar e compartilhar</strong> → <strong>Criar atalho</strong> →
                marque <strong>Abrir como janela</strong> → Criar.
              </li>
              <li>
                No <strong>Edge</strong>: menu <strong>⋮</strong> →{" "}
                <strong>Aplicativos</strong> →{" "}
                <strong>Instalar este site como um aplicativo</strong>.
              </li>
            </ol>
            <button
              type="button"
              onClick={openOwnWindow}
              className="w-full bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl"
            >
              Abrir o painel em janela própria
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="w-full text-sm font-bold py-2.5 rounded-xl bg-slate-100"
            >
              Já tenho — ocultar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
