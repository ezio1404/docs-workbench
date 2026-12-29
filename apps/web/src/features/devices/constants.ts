// Fixed values for the Devices page (access from phones and tablets).

/** How often the numbers are read again from the API. */
export const STATUS_POLL_MS = 3_000;
/** How often the countdowns move. */
export const CLOCK_TICK_MS = 1_000;
/** A device counts as "active now" when it was last seen within this time. */
export const ACTIVE_WINDOW_MS = 60_000;

/** QR error correction: "M" survives a smudged or dim screen without making the code dense. */
export const QR_ERROR_CORRECTION = "M";
/** 0 lets the encoder pick the smallest code that holds the address. */
export const QR_TYPE_AUTO = 0;
/** Light modules a scanner needs around the code, in modules (the QR standard asks for 4). */
export const QR_QUIET_ZONE = 4;

export const MS_PER_SECOND = 1_000;
export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const BYTES_PER_UNIT = 1_024;
export const BYTE_UNITS = ["B", "KB", "MB", "GB"] as const;
