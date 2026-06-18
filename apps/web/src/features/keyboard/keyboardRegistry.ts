// Single source of truth for global keyboard shortcuts. The `?` help sheet is
// generated from these bindings, and the key strings are kept simple
// ("mod+k", "[", "?") so Phase 5 can map them to Electron menu accelerators.

export type KeyboardBinding = {
  id: string;
  keys: string;
  description: string;
  // Mod-chords like the command palette stay usable while typing; bare keys
  // must never fire from inputs, textareas, or contenteditable (CM6 later).
  allowInTextEntry?: boolean;
  handler: (event: KeyboardEvent) => void;
};

type ParsedKeys = {
  alt: boolean;
  key: string;
  mod: boolean;
};

export function parseKeys(keys: string): ParsedKeys {
  const parts = keys.toLowerCase().split("+");
  return {
    alt: parts.includes("alt"),
    key: parts[parts.length - 1],
    mod: parts.includes("mod"),
  };
}

export function matchesBinding(binding: KeyboardBinding, event: KeyboardEvent): boolean {
  const parsed = parseKeys(binding.keys);
  if (event.key.toLowerCase() !== parsed.key) return false;
  if (parsed.mod !== (event.ctrlKey || event.metaKey)) return false;
  if (parsed.alt !== event.altKey) return false;
  // Shift is not matched: single printable keys already encode it in
  // event.key ("?" vs "/"), which keeps chord strings minimal.
  return true;
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

const IS_MAC = typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

export function formatKeysForDisplay(keys: string): string {
  return keys
    .split("+")
    .map((part) => {
      if (part === "mod") return IS_MAC ? "⌘" : "Ctrl";
      if (part === "alt") return IS_MAC ? "⌥" : "Alt";
      if (part === "escape") return "Esc";
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join(IS_MAC ? "" : "+");
}
