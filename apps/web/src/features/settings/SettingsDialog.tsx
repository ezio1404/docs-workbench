import { Link } from "@tanstack/react-router";
import { Search, Settings as SettingsIcon } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_READING_SETTINGS,
  READING_MEASURE_DEFAULT_CH,
  READING_SETTINGS_BOUNDS,
  type ReadingSettings,
  type ReadingWidthMode,
  type ThemeChrome,
} from "@/features/persistence/workspaceStorage";
import { useEditor } from "@/features/editor/EditorProvider";
import type { EditorLayout } from "@/features/editor/editorPersistence";
import { useSettings, type SettingsCategoryId } from "@/features/settings/SettingsProvider";
import {
  EDITOR_FONT_OPTIONS,
  FONT_LABELS,
  READING_FAST_FONT_OPTIONS,
  READING_FONT_OPTIONS,
  SYSTEM_FONT_OPTIONS,
  isFastFont,
  resolveFontStack,
  type FontKey,
} from "@/features/theme/fontPresets";
import { THEME_FAMILIES } from "@/features/theme/themes";
import { useTheme, type ThemeMode, type ThemeVariant } from "@/features/theme/ThemeProvider";
import { cn } from "@/lib/utils";

const CATEGORIES: { id: SettingsCategoryId; title: string; description: string }[] = [
  { id: "appearance", title: "Appearance", description: "Theme family, mode, variant, and interface styling." },
  { id: "typography", title: "Typography", description: "System font, reading font, line height, and width." },
  { id: "editor", title: "Editor", description: "Default mode, line numbers, and tabs for Markdown and text documents." },
];

// Explicit reading-measure range; width 0 is the "Auto" sentinel that follows
// the responsive --reading-measure-auto default (wider on large displays).
const EXPLICIT_WIDTH = { min: 50, max: 110 } as const;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatNumber(value: number, step: number) {
  return step < 1 ? value.toFixed(2) : String(Math.round(value));
}

// Self-contained gear trigger + settings hub. Theme and reading typography read
// from the shared ThemeProvider, so no props thread through the shell.
export function SettingsDialog() {
  const { getReadingSettings, updateReadingSettings } = useTheme();
  const { open, category: active, setOpen, setCategory: setActive } = useSettings();
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<ReadingSettings>(getReadingSettings);

  const update = (value: Partial<ReadingSettings>) => setDraft(updateReadingSettings(value));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter((c) => `${c.title} ${c.description}`.toLowerCase().includes(q));
  }, [query]);

  const current = CATEGORIES.find((c) => c.id === active) ?? CATEGORIES[0];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Settings" aria-label="Settings">
          <SettingsIcon className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent
        hideClose
        className="block h-[44rem] max-h-[90vh] w-[calc(100vw-2rem)] max-w-5xl overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <div className="grid h-full grid-cols-[14rem_1fr]">
          {/* Left rail: search + categories */}
          <aside className="flex h-full min-h-0 flex-col gap-3 border-r bg-muted/30 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Settings</div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search settings"
                className="h-8 pl-8 text-sm"
                placeholder="Search settings..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <nav aria-label="Settings categories" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
              {filtered.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-current={active === category.id}
                  className={cn(
                    "w-full rounded-md px-3 py-2 text-left transition-colors",
                    active === category.id ? "bg-background shadow-sm" : "hover:bg-background/60",
                  )}
                  onClick={() => setActive(category.id)}
                >
                  <div className="text-sm font-medium">{category.title}</div>
                  <div className="text-xs leading-snug text-muted-foreground">{category.description}</div>
                </button>
              ))}
              {filtered.length === 0 ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">No settings match “{query}”.</p>
              ) : null}
            </nav>
            {/* A page of its own, not a settings category: it shows a live code and device list. */}
            <Link
              className="rounded-md px-3 py-2 text-left transition-colors hover:bg-background/60"
              onClick={() => setOpen(false)}
              to="/devices"
            >
              <div className="text-sm font-medium">Devices</div>
              <div className="text-xs leading-snug text-muted-foreground">
                Open docs-workbench on a phone or tablet on the same network.
              </div>
            </Link>
            <p className="text-xs leading-snug text-muted-foreground">Settings save automatically on this device.</p>
          </aside>

          {/* Right content: header + scrolling body (fixed height = no shift) */}
          <section className="flex h-full min-h-0 flex-col">
            <header className="flex items-start justify-between gap-4 border-b px-6 py-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {current.title}
                </div>
                <h2 className="text-2xl font-bold leading-tight">{current.title}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{current.description}</p>
              </div>
              <DialogClose asChild>
                <Button variant="secondary" size="sm">
                  Done
                </Button>
              </DialogClose>
            </header>
            <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-6 py-5">
              {active === "appearance" ? (
                <AppearancePanel />
              ) : active === "editor" ? (
                <EditorPanel />
              ) : (
                <TypographyPanel draft={draft} update={update} />
              )}
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Section({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({ label, description, control }: { label: string; description?: string; control: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {description ? <p className="text-xs leading-snug text-muted-foreground">{description}</p> : null}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border bg-background p-0.5">
      {options.map((option) => {
        const activeOption = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={activeOption}
            className={cn(
              "rounded px-3 py-1 text-sm font-medium transition-colors",
              activeOption ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function NumberInput({
  value,
  min,
  max,
  step = 1,
  suffix,
  disabled,
  ariaLabel,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(() => formatNumber(value, step));
  useEffect(() => setText(formatNumber(value, step)), [value, step]);

  const commit = () => {
    const parsed = Number(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) {
      setText(formatNumber(value, step));
      return;
    }
    const snapped = step < 1 ? Math.round(parsed / step) * step : Math.round(parsed);
    const clamped = clamp(Number(snapped.toFixed(2)), min, max);
    setText(formatNumber(clamped, step));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <div className={cn("inline-flex items-center gap-1.5", disabled && "opacity-50")}>
      <input
        type="number"
        inputMode="decimal"
        aria-label={ariaLabel}
        className="h-8 w-[4.75rem] rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed"
        disabled={disabled}
        max={max}
        min={min}
        step={step}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      {suffix ? <span className="w-4 text-xs text-muted-foreground">{suffix}</span> : null}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-primary" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "inline-block h-5 w-5 rounded-full bg-background shadow transition-transform",
          checked ? "translate-x-[1.375rem]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function AppearancePanel() {
  const { themeMode, setThemeMode, family, setFamily, variant, setVariant, dark, chrome, setChrome } = useTheme();
  const activeFamily = THEME_FAMILIES.find((entry) => entry.id === family) ?? THEME_FAMILIES[0];
  // GitHub's "dimmed" only changes anything in dark mode; show the control when
  // the family offers >1 dark variant and hint when it won't be visible yet.
  const hasVariants = activeFamily.darkVariants.length > 1;

  return (
    <>
      <Section label="Theme" description="Pick how the app looks. Auto follows your system.">
        <Field
          label="Mode"
          description="Light, dark, or match the operating system."
          control={
            <SegmentedControl<ThemeMode>
              label="Theme mode"
              value={themeMode}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "auto", label: "Auto" },
              ]}
              onChange={setThemeMode}
            />
          }
        />
      </Section>

      <Section label="Family" description="The color palette used across every surface.">
        <div role="radiogroup" aria-label="Theme family" className="grid grid-cols-2 gap-3">
          {THEME_FAMILIES.map((entry) => {
            const selected = entry.id === family;
            const swatch = dark ? entry.swatch.dark : entry.swatch.light;
            return (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setFamily(entry.id)}
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                  selected ? "border-primary ring-1 ring-primary" : "hover:border-foreground/30",
                )}
              >
                <span
                  aria-hidden
                  className="mt-0.5 h-9 w-9 shrink-0 rounded-md border shadow-inner"
                  style={{ backgroundColor: swatch }}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{entry.label}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{entry.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      {hasVariants ? (
        <Section label="Variant" description={dark ? "Dark sub-palette for this family." : "Dark sub-palette — applies in dark mode."}>
          <Field
            label="Dark variant"
            control={
              <div className={cn(!dark && "opacity-60")}>
                <SegmentedControl<ThemeVariant>
                  label="Dark variant"
                  value={variant}
                  options={activeFamily.darkVariants.map((entry) => ({ value: entry.id, label: entry.label }))}
                  onChange={setVariant}
                />
              </div>
            }
          />
        </Section>
      ) : null}

      <Section label="Interface" description="Chrome density and styling.">
        <Field
          label="Tinted sidebar"
          description="Deepen the source column for stronger separation."
          control={
            <Toggle
              label="Tinted sidebar"
              checked={chrome.sidebarTint}
              onChange={(value) => setChrome({ sidebarTint: value } satisfies Partial<ThemeChrome>)}
            />
          }
        />
        <Field
          label="Disclosure arrows"
          description="Show the chevron on each tree folder."
          control={
            <Toggle
              label="Disclosure arrows"
              checked={chrome.treeArrows}
              onChange={(value) => setChrome({ treeArrows: value } satisfies Partial<ThemeChrome>)}
            />
          }
        />
        <Field
          label="Reader edge shadows"
          description="Cast a soft shadow below the header and above the pagination so the document reads as scrolling underneath."
          control={
            <Toggle
              label="Reader edge shadows"
              checked={chrome.readerEdgeShadows}
              onChange={(value) => setChrome({ readerEdgeShadows: value } satisfies Partial<ThemeChrome>)}
            />
          }
        />
      </Section>
    </>
  );
}

function EditorPanel() {
  const {
    defaultMode,
    setDefaultMode,
    previewTabsEnabled,
    setPreviewTabsEnabled,
    lineNumbersEnabled,
    setLineNumbersEnabled,
    splitPreviewHighlightsEnabled,
    setSplitPreviewHighlightsEnabled,
  } = useEditor();
  return (
    <>
      <Section
        label="Default mode"
        description="How Markdown and text documents open. A document you switch keeps its own mode."
      >
        <Field
          label="Open documents in"
          description="Office formats (PDF, DOCX, sheets) always open as a read-only preview."
          control={
            <SegmentedControl<EditorLayout>
              label="Default document mode"
              value={defaultMode}
              options={[
                { value: "source", label: "Editor" },
                { value: "split", label: "Split" },
                { value: "preview", label: "Preview" },
              ]}
              onChange={setDefaultMode}
            />
          }
        />
      </Section>

      <Section label="Gutter" description="The strip down the left edge of the editor source pane.">
        <Field
          label="Line numbers"
          description="Show line numbers in the Editor and Split source pane."
          control={
            <Toggle
              label="Line numbers"
              checked={lineNumbersEnabled}
              onChange={setLineNumbersEnabled}
            />
          }
        />
      </Section>

      <Section label="Annotations" description="Saved highlights and comments in the Split editing view.">
        <Field
          label="Highlights in Split preview"
          description="Show saved annotations and bookmarks (read-only) in the Split preview pane. They anchor to text, so they may shift while you have unsaved edits. Click one to open it in the side panel."
          control={
            <Toggle
              label="Highlights in Split preview"
              checked={splitPreviewHighlightsEnabled}
              onChange={setSplitPreviewHighlightsEnabled}
            />
          }
        />
      </Section>

      <Section label="Tabs" description="How opening documents fills the tab strip.">
        <Field
          label="Preview tabs"
          description="Single-click reuses one provisional tab (shown italic). Double-click or editing keeps it open. Off: every document opens its own tab."
          control={
            <Toggle
              label="Preview tabs"
              checked={previewTabsEnabled}
              onChange={setPreviewTabsEnabled}
            />
          }
        />
      </Section>
    </>
  );
}

// Live sample reflecting the current draft so changes are visible without
// closing the dialog. Mirrors how the reader applies font/size/line-height/width.
function TypographyPreview({ draft }: { draft: ReadingSettings }) {
  const measureCh = draft.width === 0 ? READING_MEASURE_DEFAULT_CH : draft.width;
  const maxWidth = draft.widthMode === "full" ? undefined : `${measureCh}ch`;
  return (
    <section className="space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Preview</div>
      <div className="rounded-lg border bg-background p-4">
        <p
          className="mb-3 font-semibold"
          style={{ fontFamily: resolveFontStack(draft.systemFont), fontSize: `${draft.systemFontSize}px` }}
        >
          Interface text — sidebars, tabs, and toolbars.
        </p>
        <div
          style={{
            fontFamily: resolveFontStack(draft.readingFont),
            fontSize: `${draft.fontSize}px`,
            lineHeight: draft.lineHeight,
            maxWidth,
          }}
        >
          <p>
            The quick brown fox jumps over the lazy dog. Reading text renders in the chosen font at this size,
            line height, and width, so you can judge the measure before you commit.
          </p>
          <p className="mt-3">
            <code style={{ fontFamily: resolveFontStack(draft.editorFont) }}>
              const editorFont = "preview"; // code & source pane
            </code>
          </p>
        </div>
      </div>
    </section>
  );
}

function TypographyPanel({
  draft,
  update,
}: {
  draft: ReadingSettings;
  update: (value: Partial<ReadingSettings>) => void;
}) {
  const { chrome, setChrome } = useTheme();
  const autoWidth = draft.width === 0;
  const fullWidth = draft.widthMode === "full";
  const readingIsFast = isFastFont(draft.readingFont);
  const fontOptions = (keys: FontKey[]) => keys.map((key) => ({ value: key, label: FONT_LABELS[key] }));
  // The Fast-font control drops the redundant "Fast " prefix from its labels.
  const fastFontOptions = READING_FAST_FONT_OPTIONS.map((key) => ({
    value: key,
    label: FONT_LABELS[key].replace("Fast ", ""),
  }));

  return (
    <>
      <TypographyPreview draft={draft} />

      <Section label="Interface" description="The app chrome: sidebars, tabs, and toolbars.">
        <Field
          label="System font size"
          description="Scales the whole interface, not the reading text."
          control={
            <NumberInput
              ariaLabel="System font size"
              value={draft.systemFontSize}
              min={READING_SETTINGS_BOUNDS.systemFontSize.min}
              max={READING_SETTINGS_BOUNDS.systemFontSize.max}
              suffix="px"
              onCommit={(value) => update({ systemFontSize: value })}
            />
          }
        />
        <Field
          label="System font"
          description="Font for the interface chrome."
          control={
            <SegmentedControl<FontKey>
              label="System font"
              value={draft.systemFont}
              options={fontOptions(SYSTEM_FONT_OPTIONS)}
              onChange={(value) => update({ systemFont: value })}
            />
          }
        />
      </Section>

      <Section label="Reading" description="The document text in the reader.">
        <Field
          label="Reading font"
          description="Font for the rendered document (preview and split preview)."
          control={
            <SegmentedControl<FontKey>
              label="Reading font"
              value={readingIsFast ? ("" as FontKey) : draft.readingFont}
              options={fontOptions(READING_FONT_OPTIONS)}
              onChange={(value) => update({ readingFont: value })}
            />
          }
        />
        <Field
          label="Fast fonts"
          description="Built-in bionic reading: the font bolds each word's start. Skips code; turns off the toggle below."
          control={
            <SegmentedControl<FontKey>
              label="Fast reading font"
              value={readingIsFast ? draft.readingFont : ("" as FontKey)}
              options={fastFontOptions}
              onChange={(value) => {
                update({ readingFont: value });
                // Fast fonts already bold prefixes via calt — don't double-apply.
                if (chrome.bionicReading) setChrome({ bionicReading: false } satisfies Partial<ThemeChrome>);
              }}
            />
          }
        />
        <Field
          label="Editor font"
          description="Font for the source editor and code blocks."
          control={
            <SegmentedControl<FontKey>
              label="Editor font"
              value={draft.editorFont}
              options={fontOptions(EDITOR_FONT_OPTIONS)}
              onChange={(value) => update({ editorFont: value })}
            />
          }
        />
        <Field
          label="Bionic reading"
          description={
            readingIsFast
              ? "Already built into the selected Fast font."
              : "Bold the start of each word to guide the eye and skim faster."
          }
          control={
            <Toggle
              label="Bionic reading"
              checked={chrome.bionicReading && !readingIsFast}
              disabled={readingIsFast}
              onChange={(value) => setChrome({ bionicReading: value } satisfies Partial<ThemeChrome>)}
            />
          }
        />
        <Field
          label="Reading font size"
          control={
            <NumberInput
              ariaLabel="Reading font size"
              value={draft.fontSize}
              min={READING_SETTINGS_BOUNDS.fontSize.min}
              max={READING_SETTINGS_BOUNDS.fontSize.max}
              suffix="px"
              onCommit={(value) => update({ fontSize: value })}
            />
          }
        />
        <Field
          label="Line height"
          control={
            <NumberInput
              ariaLabel="Line height"
              value={draft.lineHeight}
              min={READING_SETTINGS_BOUNDS.lineHeight.min}
              max={READING_SETTINGS_BOUNDS.lineHeight.max}
              step={0.05}
              onCommit={(value) => update({ lineHeight: value })}
            />
          }
        />
        <Field
          label="Layout"
          description={fullWidth ? "Text fills the middle column, bounded on 4k." : "Comfortable centered line length."}
          control={
            <SegmentedControl<ReadingWidthMode>
              label="Reading layout"
              value={draft.widthMode}
              options={[
                { value: "standard", label: "Standard" },
                { value: "full", label: "Full width" },
              ]}
              onChange={(value) => update({ widthMode: value })}
            />
          }
        />
        <Field
          label="Reading width"
          description={fullWidth ? "Only applies in Standard layout." : "Line length in characters."}
          control={
            <div className={cn("inline-flex items-center gap-2", fullWidth && "opacity-50")}>
              <NumberInput
                ariaLabel="Reading width"
                value={autoWidth ? READING_MEASURE_DEFAULT_CH : draft.width}
                min={EXPLICIT_WIDTH.min}
                max={EXPLICIT_WIDTH.max}
                step={2}
                suffix="ch"
                disabled={fullWidth}
                onCommit={(value) => update({ width: value })}
              />
              <button
                type="button"
                aria-pressed={autoWidth}
                disabled={fullWidth}
                title="Follow the responsive default (wider on large displays)"
                className={cn(
                  "rounded border px-2 py-1 text-xs font-medium disabled:cursor-not-allowed",
                  autoWidth ? "border-primary bg-primary text-primary-foreground" : "bg-background",
                )}
                onClick={() => update({ width: autoWidth ? READING_MEASURE_DEFAULT_CH : 0 })}
              >
                Auto
              </button>
            </div>
          }
        />
        <div className="pt-1">
          <button
            type="button"
            className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() =>
              update({
                systemFontSize: DEFAULT_READING_SETTINGS.systemFontSize,
                fontSize: DEFAULT_READING_SETTINGS.fontSize,
                lineHeight: DEFAULT_READING_SETTINGS.lineHeight,
                width: DEFAULT_READING_SETTINGS.width,
                widthMode: DEFAULT_READING_SETTINGS.widthMode,
                systemFont: DEFAULT_READING_SETTINGS.systemFont,
                editorFont: DEFAULT_READING_SETTINGS.editorFont,
                readingFont: DEFAULT_READING_SETTINGS.readingFont,
              })
            }
          >
            Reset typography to defaults
          </button>
        </div>
      </Section>
    </>
  );
}
