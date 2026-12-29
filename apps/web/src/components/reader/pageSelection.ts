// Whether the page currently has a non-collapsed selection, kept up to date by
// `selectionchange`. Reading `window.getSelection()` forces a synchronous
// layout when the DOM has pending changes, and the reader asks on every
// document commit; this flag answers the common "nothing is selected" case
// without touching layout.
let tracked = false;
let hasSelection = false;

function readPageHasSelection() {
  const selection = window.getSelection();
  return Boolean(selection && selection.rangeCount > 0 && !selection.isCollapsed);
}

/** True when some text on the page is selected. Does not force layout. */
export function pageHasSelection() {
  if (!tracked) {
    tracked = true;
    hasSelection = readPageHasSelection();
    document.addEventListener("selectionchange", () => {
      hasSelection = readPageHasSelection();
    });
  }
  return hasSelection;
}
