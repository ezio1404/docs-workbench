import { useEffect, useRef } from "react";

import { isTextEntryTarget, matchesBinding, type KeyboardBinding } from "@/features/keyboard/keyboardRegistry";

// One window-level keydown listener for the whole app. Bindings are read
// through a ref so the listener is installed exactly once and never re-bound
// as handlers change.
export function useKeyboardDispatcher(bindings: KeyboardBinding[]) {
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      const binding = bindingsRef.current.find((candidate) => matchesBinding(candidate, event));
      if (!binding) return;
      if (!binding.allowInTextEntry && isTextEntryTarget(event.target)) return;
      event.preventDefault();
      binding.handler(event);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
