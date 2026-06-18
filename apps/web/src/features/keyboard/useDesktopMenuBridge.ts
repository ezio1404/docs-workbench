import { useEffect, useRef } from "react";

import { getDesktopBridge } from "@/lib/desktop";

import type { KeyboardBinding } from "./keyboardRegistry";

// Keeps the Electron menu in sync with the keyboard registry (the single source
// of truth for shortcuts). The current bindings are shipped to the main process
// so it can build menu items + accelerators, and menu-item clicks are routed
// back to the matching binding's handler. No-op in the browser.
export function useDesktopMenuBridge(bindings: KeyboardBinding[]): void {
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;
  const lastSentRef = useRef("");

  // Subscribe once; dispatch menu commands through the latest bindings.
  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge?.onMenuCommand) return;
    return bridge.onMenuCommand((id) => {
      const binding = bindingsRef.current.find((item) => item.id === id);
      binding?.handler(new KeyboardEvent("keydown"));
    });
  }, []);

  // Re-push the registry whenever the (id, keys, description) shape changes.
  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge?.registerShortcuts) return;
    const shortcuts = bindings
      .filter((binding) => binding.id !== "close-shortcuts")
      .map(({ id, keys, description }) => ({ id, keys, description }));
    const signature = JSON.stringify(shortcuts);
    if (signature === lastSentRef.current) return;
    lastSentRef.current = signature;
    bridge.registerShortcuts(shortcuts);
  });
}
