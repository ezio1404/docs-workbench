import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type CommandPaletteItem = {
  id: string;
  label: string;
  detail: string;
  disabled?: boolean;
  run: () => void;
};

export type CommandPaletteProps = {
  items: CommandPaletteItem[];
  onClose: () => void;
  open: boolean;
  query: string;
  onQueryChange: (value: string) => void;
};

export function CommandPalette({
  items,
  onClose,
  open,
  query,
  onQueryChange,
}: CommandPaletteProps) {
  if (!open) return null;
  const cleanQuery = query.trim().toLowerCase();
  const visibleItems = items
    .filter((item) => !cleanQuery || `${item.label} ${item.detail}`.toLowerCase().includes(cleanQuery))
    .slice(0, 18);
  const runItem = (item: CommandPaletteItem) => {
    if (item.disabled) return;
    item.run();
    onClose();
    onQueryChange("");
  };

  return (
    <div className="fixed inset-0 z-50 bg-foreground/20 p-4 backdrop-blur-sm" role="presentation" onMouseDown={onClose}>
      <section
        className="mx-auto mt-[10vh] max-w-2xl overflow-hidden rounded-md border bg-background shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="border-b p-3">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              placeholder="Run command or open a file"
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  onClose();
                }
                if (event.key === "Enter") {
                  const first = visibleItems.find((item) => !item.disabled);
                  if (first) runItem(first);
                }
              }}
            />
          </div>
        </div>
        <div className="max-h-[58vh] overflow-auto p-2">
          {visibleItems.length > 0 ? (
            visibleItems.map((item) => (
              <button
                key={item.id}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted",
                  item.disabled && "cursor-not-allowed opacity-45",
                )}
                disabled={item.disabled}
                type="button"
                onClick={() => runItem(item)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
                </span>
              </button>
            ))
          ) : (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">No commands match.</div>
          )}
        </div>
      </section>
    </div>
  );
}
