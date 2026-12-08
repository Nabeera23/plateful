/** Join class names, skipping empty values. */
export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

const currency = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 0,
});

export function formatPrice(amount: number | string | null | undefined) {
  return currency.format(Number(amount ?? 0));
}

// Show times in Pakistan time regardless of where the server runs.
const TIME_ZONE = "Asia/Karachi";

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

export function formatTime(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "there";
}

/** Supabase/Postgres errors to short, friendly messages. */
export function friendlyDbError(error: { message?: string; code?: string } | null | undefined) {
  if (!error) return "Something went wrong. Please try again.";
  const known = [
    "Delivery not found",
    "This delivery can no longer be accepted",
    "Only new assignments can be declined",
    "Finish your active delivery before going offline",
    "The kitchen has not marked this order ready yet",
    "Only riders can do this",
    "You must be signed in",
  ];
  const match = known.find((text) => error.message?.includes(text));
  if (match) return match + ".";
  if (error.message?.startsWith("Cannot change status")) {
    return "That step is not available right now. Refresh to see the latest status.";
  }
  return "Something went wrong. Please try again.";
}
