/**
 * All money in this app is handled as an integer number of minor units
 * (pence for GBP, cents for EUR/USD). Floating point is never used for
 * arithmetic on money, because 0.1 + 0.2 !== 0.3 and an accounts team
 * will notice.
 */

export type Minor = number; // integer minor units, e.g. 1234 === £12.34

/** Parse a human-written amount into minor units. Returns null if unparseable. */
export function parseMoney(input: string | number | null | undefined): Minor | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }

  let s = input.trim();
  if (!s) return null;

  // Strip currency symbols, codes and spaces: "£1,234.50", "GBP 1 234,50", "1.234,50"
  s = s.replace(/[£$€]|\b(GBP|USD|EUR|INR|AUD|CAD)\b/gi, "").replace(/\s/g, "").trim();

  // Trailing/leading minus or parentheses for credits: (123.45) === -123.45
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  }

  // Decide which separator is the decimal point.
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // Whichever comes last is the decimal separator.
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma > -1) {
    // "1,50" is decimal; "1,500" is a thousands separator.
    const after = s.length - lastComma - 1;
    s = after === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  }

  if (!/^\d*\.?\d*$/.test(s) || s === "" || s === ".") return null;

  const value = Math.round(Number(s) * 100);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

/** Format minor units for display. */
export function formatMoney(minor: Minor | null | undefined, currency = "GBP"): string {
  if (minor === null || minor === undefined) return "—";
  const symbol = { GBP: "£", USD: "$", EUR: "€", INR: "₹" }[currency] ?? `${currency} `;
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const body = `${Math.floor(abs / 100).toLocaleString("en-GB")}.${String(abs % 100).padStart(2, "0")}`;
  return `${negative ? "-" : ""}${symbol}${body}`;
}

/** Multiply a unit price (minor units) by a quantity that may be fractional. */
export function multiplyQty(unitPriceMinor: Minor, quantity: number): Minor {
  return Math.round(unitPriceMinor * quantity);
}
