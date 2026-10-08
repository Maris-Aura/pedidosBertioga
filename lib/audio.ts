import type { KitchenBeeps, KitchenSound, Store } from "@/lib/types";

export function kitchenVolumeLevel(value?: number) {
  const level = Number(value);
  if (!Number.isFinite(level)) return 10;
  return Math.min(10, Math.max(1, Math.round(level)));
}

function kitchenGain(level?: number) {
  const n = kitchenVolumeLevel(level);
  // Curva mais agressiva — no máximo o bipe fica bem acima do volume do sistema.
  return 0.18 * n ** 1.55;
}

type AlarmHandle = {
  stop: () => void;
};

let sharedCtx: AudioContext | null = null;

function audioContext() {
  const AudioCtx =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export const KITCHEN_SOUNDS: { id: KitchenSound; label: string; hint: string }[] = [
  { id: "sirene", label: "Sirene", hint: "Alto, alternando — difícil de ignorar" },
  { id: "urgente", label: "Urgente", hint: "Três toques rápidos e fortes" },
  { id: "campainha", label: "Campainha", hint: "Dois tons, bem presentes" },
  { id: "classico", label: "Clássico", hint: "Bipe grave e contínuo" },
];

export async function unlockKitchenAudio() {
  const ctx = audioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    await ctx.resume();
  }
  sessionStorage.setItem("pb-kitchen-audio", "1");
  localStorage.setItem("pb-kitchen-audio", "1");
  return ctx.state === "running";
}

export function kitchenAudioReady() {
  return (
    sessionStorage.getItem("pb-kitchen-audio") === "1" ||
    localStorage.getItem("pb-kitchen-audio") === "1"
  );
}

let keepAliveOsc: OscillatorNode | null = null;

export function startKitchenKeepAlive() {
  const ctx = audioContext();
  if (!ctx || keepAliveOsc) return;
  void ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 32;
  gain.gain.value = 0.00008;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  keepAliveOsc = osc;
}

export function stopKitchenKeepAlive() {
  try {
    keepAliveOsc?.stop();
  } catch {
    // Já parado.
  }
  keepAliveOsc = null;
}

export function resumeKitchenAudio() {
  const ctx = audioContext();
  if (!ctx) return;
  void ctx.resume();
}

function connectLoud(ctx: AudioContext, source: AudioNode, volume: number) {
  const gain = ctx.createGain();
  gain.gain.value = volume;
  if (volume >= 1.6) {
    source.connect(gain);
    gain.connect(ctx.destination);
    return;
  }
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 4;
  compressor.ratio.value = 14;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.12;
  source.connect(gain);
  gain.connect(compressor);
  compressor.connect(ctx.destination);
}

function playTone(
  ctx: AudioContext,
  start: number,
  frequency: number,
  duration: number,
  volume: number,
  type: OscillatorType = "square",
  outputGain = 1,
) {
  const mix = ctx.createGain();
  const main = ctx.createOscillator();
  const sub = ctx.createOscillator();
  main.type = type;
  sub.type = "sawtooth";
  main.frequency.setValueAtTime(frequency, start);
  sub.frequency.setValueAtTime(Math.max(180, frequency * 0.5), start);
  mix.gain.setValueAtTime(0.0001, start);
  mix.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  mix.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  main.connect(mix);
  sub.connect(mix);
  connectLoud(ctx, mix, outputGain);
  main.start(start);
  sub.start(start);
  main.stop(start + duration + 0.03);
  sub.stop(start + duration + 0.03);
}

function playPattern(ctx: AudioContext, sound: KitchenSound, level?: number) {
  const now = ctx.currentTime;
  const boost = kitchenGain(level);
  if (sound === "sirene") {
    playTone(ctx, now, 760, 0.28, 0.95, "square", boost);
    playTone(ctx, now + 0.26, 1180, 0.28, 0.95, "square", boost);
    playTone(ctx, now + 0.52, 760, 0.28, 0.95, "square", boost);
    playTone(ctx, now + 0.78, 1280, 0.36, 0.98, "square", boost);
    return 1.2;
  }
  if (sound === "urgente") {
    playTone(ctx, now, 1400, 0.16, 0.98, "square", boost);
    playTone(ctx, now + 0.18, 1400, 0.16, 0.98, "square", boost);
    playTone(ctx, now + 0.36, 1680, 0.28, 1, "square", boost);
    return 0.75;
  }
  if (sound === "campainha") {
    playTone(ctx, now, 980, 0.24, 0.92, "triangle", boost);
    playTone(ctx, now + 0.2, 1320, 0.36, 0.95, "triangle", boost);
    playTone(ctx, now + 0.52, 980, 0.22, 0.9, "triangle", boost);
    return 0.85;
  }
  playTone(ctx, now, 880, 0.32, 0.98, "square", boost);
  playTone(ctx, now + 0.34, 660, 0.4, 0.95, "square", boost);
  return 0.85;
}

function vibrateKitchen() {
  try {
    navigator.vibrate?.([220, 70, 220, 70, 420]);
  } catch {
    // Alguns navegadores bloqueiam vibração.
  }
}

export function speakNewOrder(_volume?: number) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance("Um novo pedido");
  utter.lang = "pt-BR";
  utter.rate = 0.92;
  // Sempre no máximo — o controle do painel não sobe a voz do navegador o bastante.
  utter.volume = 1;
  utter.pitch = 1;
  try {
    const voices = window.speechSynthesis.getVoices();
    const pt =
      voices.find((v) => /pt-BR/i.test(v.lang) && /google|microsoft|luciana|francisca/i.test(v.name)) ||
      voices.find((v) => /pt-BR/i.test(v.lang)) ||
      voices.find((v) => /^pt/i.test(v.lang));
    if (pt) utter.voice = pt;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  } catch {
    // Alguns navegadores bloqueiam voz sem gesto do usuário.
  }
}

export function notifyNewKitchenOrder(storeName: string, url?: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  const title = `${storeName}: um novo pedido`;
  const body = "Um novo pedido chegou na cozinha. Toque para abrir o painel.";
  const payload = { type: "pb-new-order", title, body, url: url || window.location.href };
  const showFallback = () => {
    try {
      new Notification(title, {
        body,
        tag: "pb-new-order",
        requireInteraction: true,
      });
    } catch {
      // Notificações podem falhar em aba em segundo plano.
    }
  };
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage(payload);
    // Reforço no mobile: também tenta Notification direta.
    showFallback();
    return;
  }
  void navigator.serviceWorker?.ready
    .then((reg) =>
      reg.showNotification(title, {
        body,
        tag: "pb-new-order",
        requireInteraction: true,
        data: { url: payload.url },
      } as NotificationOptions),
    )
    .catch(showFallback);
}

export async function requestKitchenNotifications() {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "default") return;
  try {
    await Notification.requestPermission();
  } catch {
    // Permissão de notificação é opcional.
  }
}

let lastKitchenAlertAt = 0;

export function alertNewKitchenOrder(
  store: Pick<Store, "kitchen_sound" | "kitchen_beeps" | "kitchen_volume" | "name">,
) {
  const now = Date.now();
  if (now - lastKitchenAlertAt < 1200) return;
  lastKitchenAlertAt = now;
  playKitchenBeeps(
    store.kitchen_sound ?? "sirene",
    store.kitchen_beeps ?? 3,
    store.kitchen_volume,
  );
  window.setTimeout(() => {
    speakNewOrder(store.kitchen_volume);
    // Segunda fala reforça no mobile (volume do speechSynthesis é limitado pelo SO).
    window.setTimeout(() => speakNewOrder(store.kitchen_volume), 1600);
  }, 450);
  if (store.name) notifyNewKitchenOrder(store.name, window.location.href);
}

export function playKitchenBeeps(
  sound: KitchenSound = "sirene",
  times: KitchenBeeps | number = 3,
  volume?: number,
) {
  const ctx = audioContext();
  if (!ctx) return;
  const count = Math.min(3, Math.max(1, Number(times) || 1)) as KitchenBeeps;
  void ctx.resume().then(() => {
    vibrateKitchen();
    const gap = sound === "urgente" ? 850 : 1100;
    for (let index = 0; index < count; index += 1) {
      window.setTimeout(() => {
        if (ctx.state === "suspended") return;
        playPattern(ctx, sound, volume);
      }, index * gap);
    }
  });
}

export function previewKitchenSound(
  sound: KitchenSound = "sirene",
  beeps: KitchenBeeps | number = 1,
  volume?: number,
) {
  playKitchenBeeps(sound, beeps, volume);
}

export function startLoopAlarm(
  sound: KitchenSound = "sirene",
  beeps: KitchenBeeps | number = 3,
  volume?: number,
): AlarmHandle {
  playKitchenBeeps(sound, beeps, volume);
  return { stop: () => undefined };
}
