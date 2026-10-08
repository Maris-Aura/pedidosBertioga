export const STORE_CITY = "Bertioga - SP";

export function composeStreetAddress(
  street: string,
  number: string,
  complement?: string,
) {
  return [street.trim(), number.trim(), complement?.trim()].filter(Boolean).join(", ");
}

export function splitStreetAddress(address: string) {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return { street: "", number: "", complement: "" };
  const numberIndex = parts.findIndex((part) => /^\d+[A-Za-z]?$/.test(part));
  if (numberIndex >= 0) {
    return {
      street: parts.slice(0, numberIndex).join(", ") || parts[0],
      number: parts[numberIndex],
      complement: parts.slice(numberIndex + 1).join(", "),
    };
  }
  if (parts.length === 1) return { street: parts[0], number: "", complement: "" };
  return {
    street: parts[0],
    number: parts[1],
    complement: parts.slice(2).join(", "),
  };
}

export function fullDeliveryAddress(
  address: string | null | undefined,
  neighborhood?: string | null,
  city = STORE_CITY,
) {
  return [address?.trim(), neighborhood?.trim(), city].filter(Boolean).join(", ");
}

export function mapsSearchUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function mapsDirectionsUrl(query: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}

export function mapsEmbedUrl(query: string) {
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`;
}
