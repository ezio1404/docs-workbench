import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatKeysForDisplay, type KeyboardBinding } from "@/features/keyboard/keyboardRegistry";

export function ShortcutsSheet({
  bindings,
  onClose,
  open,
}: {
  bindings: KeyboardBinding[];
  onClose: () => void;
  open: boolean;
}) {
  if (!open) return null;
  return (
    <div
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border bg-background p-4 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Keyboard shortcuts</h2>
          <Button variant="secondary" size="icon" aria-label="Close shortcuts" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="space-y-1.5">
          {bindings.map((binding) => (
            <div key={binding.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-muted-foreground">{binding.description}</span>
              <kbd className="shrink-0 rounded border bg-muted px-2 py-0.5 font-mono text-xs">
                {formatKeysForDisplay(binding.keys)}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
