export const ACTIVE_READER_REQUEST_REFERRER = "active-reader-request";
export const ACTIVE_READER_REFERRER = "active-reader";
export const READER_TAB_REFERRER_PREFIX = "reader-tab";
export const COMPARE_PANE_REFERRER_PREFIX = "compare-pane";
export const VISIBLE_LIBRARY_PREFETCH_LIMIT = 4;

// Previous/next and adjacent-tab documents are prefetched this long after a
// document is shown. The pause lets the open's own follow-up work (editor text,
// marks) reach the screen first: with no pause a cold open took two more React
// commits and about 10 ms longer. It has to stay well under the gap between
// quick clicks down a list (measured at 120 ms), or the next document is never
// loaded in time; 200 ms was too long.
export const NEIGHBOUR_PREFETCH_DELAY_MS = 60;

// A document is reported to the API as recently opened once the reader has
// stayed on it this long. Documents clicked past on the way to another are not
// reported, so a quick run through a list sends no extra requests.
export const RECENT_DOCUMENT_DWELL_MS = 1000;

// While the next document loads, the previous one stays on screen. The loading
// surface replaces it only when the load takes longer than this.
export const READER_PENDING_SURFACE_DELAY_MS = 180;
