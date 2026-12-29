import {
  BYTE_UNITS,
  BYTES_PER_UNIT,
  HOURS_PER_DAY,
  MINUTES_PER_HOUR,
  MS_PER_SECOND,
  SECONDS_PER_MINUTE,
} from "@/features/devices/constants";

const numberFormat = new Intl.NumberFormat();
const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function count(value: number): string {
  return numberFormat.format(value);
}

export function plural(value: number, word: string): string {
  return `${count(value)} ${word}${value === 1 ? "" : "s"}`;
}

/** `1.4 MB`: one decimal above bytes. */
export function bytes(value: number): string {
  let amount = value;
  let unit = 0;
  while (amount >= BYTES_PER_UNIT && unit < BYTE_UNITS.length - 1) {
    amount /= BYTES_PER_UNIT;
    unit += 1;
  }
  return `${unit === 0 ? amount : amount.toFixed(1)} ${BYTE_UNITS[unit]}`;
}

/** A length of time in its two largest parts: `9m 42s`, `3h 5m`, `6d 23h`. */
export function span(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / MS_PER_SECOND));
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const days = Math.floor(hours / HOURS_PER_DAY);
  if (days > 0) return `${days}d ${hours % HOURS_PER_DAY}h`;
  if (hours > 0) return `${hours}h ${minutes % MINUTES_PER_HOUR}m`;
  if (minutes > 0) return `${minutes}m ${seconds % SECONDS_PER_MINUTE}s`;
  return `${seconds}s`;
}

export function when(iso: string): string {
  return timeFormat.format(new Date(iso));
}

/** `1 hour`, `8 hours`, `1 day`, `7 days`. */
export function hoursLabel(hours: number): string {
  return hours < HOURS_PER_DAY ? plural(hours, "hour") : plural(hours / HOURS_PER_DAY, "day");
}

/** One spelling for a folder, so `D:\Docs` and `d:/docs/` compare as equal. */
export function folderKey(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}
