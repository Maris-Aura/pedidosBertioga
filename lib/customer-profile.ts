export type CustomerProfile = {
  phone: string;
  name: string;
  cpf: string;
  email: string;
};

const KEY = "pb-customer-profile";

function empty(): CustomerProfile {
  return { phone: "", name: "", cpf: "", email: "" };
}

function readRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, value);
    sessionStorage.setItem(KEY, value);
  } catch {
    /* private mode */
  }
}

export function readCustomerProfile(): CustomerProfile {
  const raw = readRaw();
  if (!raw) return empty();
  try {
    const parsed = JSON.parse(raw) as Partial<CustomerProfile>;
    return {
      phone: parsed.phone ?? "",
      name: parsed.name ?? "",
      cpf: parsed.cpf ?? "",
      email: parsed.email ?? "",
    };
  } catch {
    return empty();
  }
}

export function writeCustomerProfile(profile: CustomerProfile) {
  writeRaw(JSON.stringify(profile));
}

export function patchCustomerProfile(patch: Partial<CustomerProfile>) {
  const current = readCustomerProfile();
  const next: CustomerProfile = { ...current, ...patch };
  if (!next.phone.trim()) next.phone = current.phone;
  if (!next.name.trim()) next.name = current.name;
  writeCustomerProfile(next);
}
