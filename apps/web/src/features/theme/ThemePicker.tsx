import { Check, Palette, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSettings } from "@/features/settings/SettingsProvider";
import { THEME_FAMILIES } from "@/features/theme/themes";
import { useTheme, type ThemeMode } from "@/features/theme/ThemeProvider";
import { cn } from "@/lib/utils";

const MODES: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "auto", label: "Auto" },
];

// Compact header picker: quick mode + family/variant without leaving the page,
// with a link into the full Settings → Appearance grid. The dialog stays the
// single source of truth; this just drives the same ThemeProvider/Settings state.
export function ThemePicker() {
  const { themeMode, setThemeMode, family, setFamily, variant, setVariant, dark } = useTheme();
  const { openSettings } = useSettings();
  const [open, setOpen] = useState(false);

  const activeFamily = THEME_FAMILIES.find((entry) => entry.id === family) ?? THEME_FAMILIES[0];
  const activeSwatch = dark ? activeFamily.swatch.dark : activeFamily.swatch.light;
  const hasVariants = activeFamily.darkVariants.length > 1;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" title="Theme" aria-label="Theme">
          <span className="relative inline-flex h-4 w-4 items-center justify-center">
            <Palette className="h-4 w-4" />
            <span
              aria-hidden
              className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full border border-background"
              style={{ backgroundColor: activeSwatch }}
            />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-4 p-3">
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mode</div>
          <div role="group" aria-label="Theme mode" className="inline-flex w-full rounded-md border bg-background p-0.5">
            {MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                aria-pressed={themeMode === mode.value}
                className={cn(
                  "flex-1 rounded px-2 py-1 text-xs font-medium transition-colors",
                  themeMode === mode.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setThemeMode(mode.value)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Family</div>
          <div role="radiogroup" aria-label="Theme family" className="space-y-1">
            {THEME_FAMILIES.map((entry) => {
              const selected = entry.id === family;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setFamily(entry.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                    selected ? "bg-muted font-medium" : "hover:bg-muted/60",
                  )}
                >
                  <span
                    aria-hidden
                    className="h-4 w-4 shrink-0 rounded-sm border"
                    style={{ backgroundColor: dark ? entry.swatch.dark : entry.swatch.light }}
                  />
                  <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                  {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" /> : null}
                </button>
              );
            })}
          </div>
        </div>

        {hasVariants ? (
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Variant{!dark ? " · dark mode" : ""}
            </div>
            <div
              role="group"
              aria-label="Dark variant"
              className={cn("inline-flex w-full rounded-md border bg-background p-0.5", !dark && "opacity-60")}
            >
              {activeFamily.darkVariants.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={variant === entry.id}
                  className={cn(
                    "flex-1 rounded px-2 py-1 text-xs font-medium transition-colors",
                    variant === entry.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  onClick={() => setVariant(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={() => {
            setOpen(false);
            openSettings("appearance");
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          More appearance settings…
        </button>
      </PopoverContent>
    </Popover>
  );
}
