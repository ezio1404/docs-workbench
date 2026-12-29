// Tunables for the editor workspace.

// Edits are reported to React (dirty flag, split preview, cursor line) after
// typing pauses for this long.
export const DOC_CHANGE_DEBOUNCE_MS = 250;

// Editor sessions (text, undo history, cursor) kept for documents without
// unsaved edits. Older clean sessions are dropped first; a session with unsaved
// edits is never dropped.
export const MAX_CLEAN_EDITOR_SESSIONS = 48;

// Outline "follow" in Editor/Split: the heading whose line sits this far below
// the top edge of the editor is the active section.
export const OUTLINE_FOLLOW_TOP_OFFSET_PX = 8;

// CM6 measure-request key, so repeated follow requests in one frame collapse.
export const OUTLINE_FOLLOW_MEASURE_KEY = "outline-follow";

// CM6 measure-request key for putting a document back at its parked scroll
// offset after a switch.
export const SCROLL_RESTORE_MEASURE_KEY = "scroll-restore";

// Raw-text reads started ahead of the editor tab (on hover and at click time). Only the
// newest few are kept, and one is used only while this fresh, so a read that
// was never consumed cannot hand the editor old text.
export const MAX_WARM_EDITOR_READS = 4;
// Hover-started reads allowed in flight at once; further hovers are skipped.
export const MAX_SPECULATIVE_EDITOR_READS_IN_FLIGHT = 2;
export const WARM_EDITOR_READ_MAX_AGE_MS = 3000;
