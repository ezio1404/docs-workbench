import type { AIChatSettings } from "@/lib/api";

export const TONE_OPTIONS = [
  { value: "mentor", label: "Mentor" },
  { value: "direct", label: "Direct" },
  { value: "concise", label: "Concise" },
  { value: "detailed", label: "Detailed" },
  { value: "review", label: "Review" },
  { value: "cto", label: "CTO" },
];

const DETAIL_LEVEL_OPTIONS = [
  { value: "brief", label: "Brief" },
  { value: "balanced", label: "Balanced" },
  { value: "deep", label: "Deep" },
];

const WARMTH_OPTIONS = [
  { value: "warm", label: "Warm" },
  { value: "default", label: "Default" },
  { value: "neutral", label: "Neutral" },
];

const ENTHUSIASM_OPTIONS = [
  { value: "encouraging", label: "Encouraging" },
  { value: "default", label: "Default" },
  { value: "restrained", label: "Restrained" },
];

const STRUCTURE_OPTIONS = [
  { value: "headers_lists", label: "Headers & Lists" },
  { value: "default", label: "Default" },
  { value: "compact", label: "Compact" },
];

const LEARNING_MODE_OPTIONS = [
  { value: "guided", label: "Guided learning" },
  { value: "answer_first", label: "Answer first" },
  { value: "off", label: "Off" },
];

function SettingRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center">
      <span className="min-w-0 truncate">{label}</span>
      <select
        className="h-8 min-w-0 rounded-md border border-[hsl(var(--agent-accent)/0.36)] bg-background px-2 text-sm font-normal text-foreground outline-none focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.28)]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AIChatPersonalizationControls({
  settings,
  onSettingsChange,
}: {
  settings: AIChatSettings;
  onSettingsChange: (value: Partial<AIChatSettings>) => void;
}) {
  return (
    <div className="rounded-md border border-[hsl(var(--agent-accent)/0.26)] bg-[hsl(var(--agent-accent)/0.06)] p-3">
      <div className="mb-2 text-xs font-bold uppercase text-[hsl(var(--agent-accent))]">Personalization</div>
      <div className="space-y-2">
        <SettingRow label="Base style and tone" options={TONE_OPTIONS} value={settings.tone} onChange={(tone) => onSettingsChange({ tone })} />
        <SettingRow
          label="Detail"
          options={DETAIL_LEVEL_OPTIONS}
          value={settings.detail_level}
          onChange={(detail_level) => onSettingsChange({ detail_level })}
        />
      </div>
      <div className="mb-2 mt-3 text-xs font-bold uppercase text-muted-foreground">Characteristics</div>
      <div className="space-y-2">
        <SettingRow label="Warm" options={WARMTH_OPTIONS} value={settings.warmth} onChange={(warmth) => onSettingsChange({ warmth })} />
        <SettingRow
          label="Enthusiastic"
          options={ENTHUSIASM_OPTIONS}
          value={settings.enthusiasm}
          onChange={(enthusiasm) => onSettingsChange({ enthusiasm })}
        />
        <SettingRow
          label="Headers & Lists"
          options={STRUCTURE_OPTIONS}
          value={settings.structure}
          onChange={(structure) => onSettingsChange({ structure })}
        />
        <SettingRow
          label="Help me learn"
          options={LEARNING_MODE_OPTIONS}
          value={settings.learning_mode}
          onChange={(learning_mode) => onSettingsChange({ learning_mode })}
        />
      </div>
    </div>
  );
}
