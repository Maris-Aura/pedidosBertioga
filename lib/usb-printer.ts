/**
 * Impressão térmica direta via Web Serial API (ESC/POS RAW).
 * Funciona no Chrome/Edge desktop com impressora USB em modo serial/COM.
 */

import { formatThermalReceipt } from "@/lib/thermal-receipt";
import {
  storePrinterCopies,
  type PrinterPaperWidth,
} from "@/lib/store-printer";
import type { OrderWithDetails, Store } from "@/lib/types";

const STORAGE_KEY = "pb-usb-serial-printer";
const BAUD_KEY = "pb-usb-serial-baud";

/** Bauds comuns em térmicas ESC/POS (ordem de tentativa). */
const BAUD_CANDIDATES = [9600, 115200, 38400, 19200, 57600, 4800] as const;

type SerialOptions = {
  baudRate: number;
  bufferSize?: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: "none" | "even" | "odd";
  flowControl?: "none" | "hardware";
};

type SerialPortLike = {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open: (options: SerialOptions) => Promise<void>;
  close: () => Promise<void>;
  forget?: () => Promise<void>;
  getInfo: () => { usbVendorId?: number; usbProductId?: number };
};

type SerialNavigator = Navigator & {
  serial?: {
    requestPort: (options?: {
      filters?: { usbVendorId?: number; usbProductId?: number }[];
    }) => Promise<SerialPortLike>;
    getPorts: () => Promise<SerialPortLike[]>;
  };
};

let activePort: SerialPortLike | null = null;
let openPromise: Promise<SerialPortLike> | null = null;

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeUsbPrinter(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function webSerialSupported() {
  if (typeof navigator === "undefined") return false;
  return Boolean((navigator as SerialNavigator).serial);
}

export function usbPrinterConnected() {
  return Boolean(activePort?.writable);
}

export function usbPrinterRemembered() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberConnected(connected: boolean) {
  try {
    if (connected) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  notify();
}

function savedBaud(): number {
  try {
    const raw = Number(localStorage.getItem(BAUD_KEY));
    if (BAUD_CANDIDATES.includes(raw as (typeof BAUD_CANDIDATES)[number])) return raw;
  } catch {
    // ignore
  }
  return 9600;
}

function saveBaud(baud: number) {
  try {
    localStorage.setItem(BAUD_KEY, String(baud));
  } catch {
    // ignore
  }
}

function openErrorMessage(error: unknown) {
  const raw = error instanceof Error ? error.message : String(error);
  if (/already open/i.test(raw)) {
    return "A porta já está aberta nesta aba. Atualize a página e tente de novo.";
  }
  if (/Failed to open|Access denied|DEVICE_IN_USE|busy|in use/i.test(raw)) {
    return [
      "Não foi possível abrir a porta USB (está em uso ou bloqueada).",
      "1) Feche outros programas da impressora (teste de fábrica, outro Chrome/Edge).",
      "2) Em Configurações → Impressoras, pause/remova a fila desta USB Printer.",
      "3) Desconecte o cabo USB, espere 3s e reconecte.",
      "4) Clique de novo em Conectar e escolha a porta COM (não só “USB Printer” se houver as duas).",
    ].join(" ");
  }
  return `Falha ao abrir a impressora: ${raw}`;
}

async function safeClose(port: SerialPortLike | null) {
  if (!port) return;
  try {
    await port.close();
  } catch {
    // Já fechada ou sem permissão.
  }
}

async function releaseAllKnownPorts() {
  await safeClose(activePort);
  activePort = null;
  const serial = (navigator as SerialNavigator).serial;
  if (!serial) return;
  try {
    const ports = await serial.getPorts();
    for (const port of ports) {
      await safeClose(port);
    }
  } catch {
    // ignore
  }
}

async function openPort(port: SerialPortLike, preferredBaud = savedBaud()) {
  // Se já temos streams, reutiliza.
  if (port.writable && port.readable) {
    activePort = port;
    rememberConnected(true);
    return port;
  }

  if (activePort && activePort !== port) {
    await safeClose(activePort);
    activePort = null;
  }

  // Fecha tentativa anterior na mesma porta antes de reabrir.
  await safeClose(port);

  const ordered = [
    preferredBaud,
    ...BAUD_CANDIDATES.filter((b) => b !== preferredBaud),
  ];

  let lastError: unknown;
  for (const baudRate of ordered) {
    try {
      await port.open({
        baudRate,
        bufferSize: 16_384,
        dataBits: 8,
        stopBits: 1,
        parity: "none",
        flowControl: "none",
      });
      if (!port.writable) {
        await safeClose(port);
        throw new Error("Porta abriu sem canal de escrita.");
      }
      activePort = port;
      saveBaud(baudRate);
      rememberConnected(true);
      return port;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (/already open/i.test(message)) {
        // Chrome: porta já aberta nesta página — usa como está.
        if (port.writable) {
          activePort = port;
          saveBaud(baudRate);
          rememberConnected(true);
          return port;
        }
      }
      await safeClose(port);
    }
  }

  rememberConnected(false);
  throw new Error(openErrorMessage(lastError));
}

/** Usuário escolhe a impressora USB (precisa de gesto de clique). */
export async function connectUsbPrinter() {
  const serial = (navigator as SerialNavigator).serial;
  if (!serial) {
    throw new Error(
      "Este navegador não tem Web Serial. Use Chrome ou Edge no computador.",
    );
  }

  // Libera locks da sessão anterior antes do diálogo.
  await releaseAllKnownPorts();

  const port = await serial.requestPort();
  await openPort(port, savedBaud());
  return true;
}

/** Esquece autorização da porta (para escolher de novo). */
export async function forgetUsbPrinter() {
  await releaseAllKnownPorts();
  const serial = (navigator as SerialNavigator).serial;
  if (serial) {
    try {
      const ports = await serial.getPorts();
      for (const port of ports) {
        if (typeof port.forget === "function") {
          await port.forget();
        }
      }
    } catch {
      // ignore
    }
  }
  rememberConnected(false);
  try {
    localStorage.removeItem(BAUD_KEY);
  } catch {
    // ignore
  }
}

/** Reabre porta já autorizada (sem novo diálogo). */
export async function reconnectUsbPrinter() {
  if (activePort?.writable) return true;
  if (openPromise) {
    await openPromise;
    return usbPrinterConnected();
  }
  const serial = (navigator as SerialNavigator).serial;
  if (!serial) return false;
  openPromise = (async () => {
    const ports = await serial.getPorts();
    if (!ports.length) {
      rememberConnected(false);
      throw new Error("Nenhuma impressora USB autorizada. Clique em Conectar.");
    }
    return openPort(ports[0], savedBaud());
  })();
  try {
    await openPromise;
    return true;
  } catch {
    return false;
  } finally {
    openPromise = null;
  }
}

export async function disconnectUsbPrinter() {
  await releaseAllKnownPorts();
  rememberConnected(false);
}

/** Monta buffer ESC/POS: init + texto + avanço + corte parcial. */
export function buildEscPosBuffer(text: string): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: number[] = [];
  // ESC @ — inicializa
  chunks.push(0x1b, 0x40);
  // Code page PC850 / Latin (melhor para acentos já removidos)
  chunks.push(0x1b, 0x74, 0x10);
  // Texto com CRLF (muitas térmicas preferem \r\n)
  const body = encoder.encode(text.replace(/\n/g, "\r\n"));
  for (const byte of body) chunks.push(byte);
  // Avança papel (ESC d n)
  chunks.push(0x1b, 0x64, 0x05);
  // Corte parcial (GS V 1) — se a impressora não cortar, só avança
  chunks.push(0x1d, 0x56, 0x01);
  return new Uint8Array(chunks);
}

export async function writeRawToUsbPrinter(data: Uint8Array) {
  if (!activePort?.writable) {
    const ok = await reconnectUsbPrinter();
    if (!ok || !activePort?.writable) {
      throw new Error("Impressora USB não conectada.");
    }
  }
  const writer = activePort.writable.getWriter();
  try {
    await writer.write(data);
  } finally {
    writer.releaseLock();
  }
}

export async function printOrderEscPos(
  store: Store,
  order: OrderWithDetails,
  options?: { paper?: PrinterPaperWidth; copies?: number },
) {
  // USB RAW: padrão 58mm / 32 colunas (como iFood / 99Food).
  const paper = options?.paper ?? "58mm";
  const width: PrinterPaperWidth = paper === "80mm" ? "80mm" : "58mm";
  const copies = options?.copies ?? storePrinterCopies(store);
  const text = formatThermalReceipt(store, order, width);
  const buffer = buildEscPosBuffer(text);
  for (let i = 0; i < copies; i += 1) {
    await writeRawToUsbPrinter(buffer);
    if (i < copies - 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }
  }
}

/** Preferência: USB Serial se conectada; senão false para o caller fazer fallback. */
export async function tryPrintOrderUsb(store: Store, order: OrderWithDetails) {
  if (!webSerialSupported()) return false;
  if (!usbPrinterConnected() && !usbPrinterRemembered()) return false;
  try {
    if (!usbPrinterConnected()) {
      const ok = await reconnectUsbPrinter();
      if (!ok) return false;
    }
    await printOrderEscPos(store, order);
    return true;
  } catch {
    return false;
  }
}
