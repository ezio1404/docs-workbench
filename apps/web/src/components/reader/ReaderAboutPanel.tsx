import type { MetadataField } from "@/lib/api";
import { cn } from "@/lib/utils";

// Phase 4 — Layer 2 of the open metadata model (ADR-009): a small lens registry
// projects the provenance-tagged property bag. Claimed keys/types get a styled
// lens; everything else falls back to a generic key/value row rendered by its
// inferred `type`. Unknown keys always render — the bag is schema-free.

type Lens = "title" | "tags" | "date" | "url" | "list" | "generic";

function lensFor(field: MetadataField): Lens {
  const key = field.key.toLowerCase();
  if (key === "title") return "title";
  if (key === "tags") return "tags";
  if (field.type === "date") return "date";
  if (field.type === "url") return "url";
  if (field.type === "list") return "list";
  return "generic";
}

const SOURCE_BADGE_STYLES: Record<string, string> = {
  frontmatter: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200",
  sidecar: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-200",
  path: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200",
};
const DEFAULT_SOURCE_BADGE_STYLE =
  "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200";

export function SourceBadge({ source }: { source: string }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide",
        SOURCE_BADGE_STYLES[source] || DEFAULT_SOURCE_BADGE_STYLE,
      )}
      title={`source: ${source}`}
    >
      {source}
    </span>
  );
}

function formatDate(raw: string) {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  // An invalid default locale (e.g. en-US@posix under a POSIX LANG) makes this
  // throw, which kills the reader route render mid-navigation — fall back.
  try {
    return parsed.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return parsed.toISOString().slice(0, 10);
  }
}

function fieldValues(field: MetadataField) {
  return field.values && field.values.length > 0 ? field.values : [field.raw];
}

function LensValue({
  field,
  lens,
  onSelectTag,
}: {
  field: MetadataField;
  lens: Lens;
  onSelectTag?: (tag: string) => void;
}) {
  const values = fieldValues(field);
  if (lens === "tags" || lens === "list") {
    // Phase 5: a tag is a hyperedge — clicking a tag chip jumps to its
    // shared-tag expansion in the Connections panel. Plain `list` chips stay
    // static (they are attributes, not edges).
    const interactiveTags = lens === "tags" && onSelectTag;
    return (
      <div className="flex flex-wrap gap-1">
        {values.map((value, index) => {
          const className =
            "rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary";
          if (interactiveTags) {
            return (
              <button
                key={`${value}-${index}`}
                type="button"
                className={cn(className, "hover:bg-primary/20 hover:underline")}
                title={`Show documents tagged #${value}`}
                onClick={() => onSelectTag(value)}
              >
                {`#${value}`}
              </button>
            );
          }
          return (
            <span key={`${value}-${index}`} className={className}>
              {lens === "tags" ? `#${value}` : value}
            </span>
          );
        })}
      </div>
    );
  }
  const href = values[0]?.trim() || "";
  if (lens === "url" && href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="break-all text-primary underline-offset-2 hover:underline"
      >
        {href}
      </a>
    );
  }
  if (lens === "date" && href) {
    return <span className="break-words">{formatDate(href)}</span>;
  }
  return <span className="break-words">{values.join(", ").trim() || "(empty)"}</span>;
}

export function AboutPanel({
  fields,
  frontmatter,
  onSelectTag,
}: {
  fields?: MetadataField[];
  frontmatter?: string;
  onSelectTag?: (tag: string) => void;
}) {
  const bag = fields ?? [];
  if (bag.length === 0) return null;

  const titleField = bag.find((field) => lensFor(field) === "title");
  const rows = bag.filter((field) => field !== titleField);

  // Group by provenance so the source badge lives once on a section header
  // instead of repeating on every row. Preserve first-seen source order.
  const groups: { source: string; fields: MetadataField[] }[] = [];
  for (const field of rows) {
    let group = groups.find((g) => g.source === field.source);
    if (!group) {
      group = { source: field.source, fields: [] };
      groups.push(group);
    }
    group.fields.push(field);
  }

  return (
    <section className="about-panel rounded-lg border bg-background p-4" aria-label="About this doc">
      <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">About this doc</h2>
      {titleField && (
        <div className="mb-3 flex items-baseline gap-2">
          <h3 className="text-base font-semibold leading-tight">{fieldValues(titleField).join(" ")}</h3>
          <SourceBadge source={titleField.source} />
        </div>
      )}
      {groups.map((group) => (
        <div key={group.source} className="mt-3 border-t pt-3 first:mt-0 first:border-t-0 first:pt-0">
          <div className="mb-2">
            <SourceBadge source={group.source} />
          </div>
          <dl className="grid gap-x-3 gap-y-2 text-sm sm:grid-cols-[minmax(90px,160px)_minmax(0,1fr)]">
            {group.fields.map((field) => {
              const lens = lensFor(field);
              return (
                <div key={`${field.source}:${field.key}`} className="contents">
                  <dt className="min-w-0 break-words font-medium text-muted-foreground">{field.key}</dt>
                  <dd className="min-w-0">
                    <LensValue field={field} lens={lens} onSelectTag={onSelectTag} />
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
      {frontmatter?.trim() && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Raw frontmatter</summary>
          <pre className="mt-2 overflow-auto rounded-md bg-muted p-3 text-xs">
            <code>{frontmatter}</code>
          </pre>
        </details>
      )}
    </section>
  );
}
