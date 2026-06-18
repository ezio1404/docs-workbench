import type { DocumentPagination } from "@/lib/api";
import { cn } from "@/lib/utils";

type DocumentTypeInfo = {
  extension?: string | null;
  frontmatter?: string | null;
  has_obsidian?: boolean | null;
  pagination?: DocumentPagination | null;
  renderer?: string | null;
  title_source?: string | null;
};

type MarkdownFlavor = "markdown" | "obsidian" | "docusaurus" | "frontmatter";

const FILE_TYPE_PILL_STYLES: Record<string, string> = {
  ".csv": "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-200",
  ".docx": "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200",
  ".htm": "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-200",
  ".html": "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-200",
  ".pdf": "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-200",
  ".txt": "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-500/30 dark:bg-zinc-500/15 dark:text-zinc-200",
  ".xlsx": "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200",
};

const MARKDOWN_FLAVOR_STYLES: Record<MarkdownFlavor, string> = {
  docusaurus: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200",
  frontmatter: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200",
  markdown: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200",
  obsidian: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-200",
};

const DEFAULT_FILE_TYPE_PILL_STYLE =
  "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200";

const DOCUSAURUS_FRONTMATTER_RE =
  /^(sidebar_label|sidebar_position|pagination_label|pagination_next|pagination_prev|pagination_previous|slug|custom_edit_url|toc_min_heading_level|toc_max_heading_level):/im;

function cleanExtension(extension?: string | null) {
  const value = extension?.trim().toLowerCase() || "";
  return value ? (value.startsWith(".") ? value : `.${value}`) : "";
}

function fileExtensionLabel(extension?: string | null) {
  const value = cleanExtension(extension);
  return value ? value.replace(/^\./, "").toUpperCase() : "FILE";
}

function hasDocusaurusHints(document: DocumentTypeInfo) {
  const titleSource = document.title_source?.trim().toLowerCase() || "";
  return (
    Boolean(document.pagination) ||
    titleSource === "frontmatter.sidebar_label" ||
    titleSource === "frontmatter.pagination_label" ||
    DOCUSAURUS_FRONTMATTER_RE.test(document.frontmatter || "")
  );
}

function hasFrontmatterHints(document: DocumentTypeInfo) {
  const titleSource = document.title_source?.trim().toLowerCase() || "";
  return titleSource.startsWith("frontmatter.") || Boolean(document.frontmatter?.trim());
}

function markdownFlavor(document: DocumentTypeInfo): MarkdownFlavor {
  if (document.renderer === "obsidian" || document.has_obsidian) return "obsidian";
  if (hasDocusaurusHints(document)) return "docusaurus";
  if (hasFrontmatterHints(document)) return "frontmatter";
  return "markdown";
}

function markdownFlavorLabel(flavor: MarkdownFlavor) {
  if (flavor === "docusaurus") return "Docusaurus";
  if (flavor === "frontmatter") return "Frontmatter";
  if (flavor === "obsidian") return "Obsidian";
  return "Markdown";
}

export function documentTypeMeta(document: DocumentTypeInfo) {
  const extension = cleanExtension(document.extension);
  const extensionLabel = fileExtensionLabel(extension);
  const flavor = extension === ".md" ? markdownFlavor(document) : null;
  const flavorLabel = flavor ? markdownFlavorLabel(flavor) : null;
  const label = flavorLabel ? `${extensionLabel} · ${flavorLabel}` : extensionLabel;
  const title = flavorLabel ? `${extensionLabel} file, ${flavorLabel} Markdown flavor` : `${extensionLabel} file`;
  return { extension, extensionLabel, flavor, flavorLabel, label, title };
}

export function DocumentTypePill({
  className,
  document,
  size = "sm",
}: {
  className?: string;
  document: DocumentTypeInfo;
  size?: "sm" | "md";
}) {
  const { extension, flavor, label, title } = documentTypeMeta(document);

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border font-bold leading-none",
        size === "md" ? "h-6 px-2 text-[11px]" : "h-5 px-1.5 text-[10px]",
        flavor ? MARKDOWN_FLAVOR_STYLES[flavor] : FILE_TYPE_PILL_STYLES[extension] || DEFAULT_FILE_TYPE_PILL_STYLE,
        className,
      )}
      title={title}
    >
      {label}
    </span>
  );
}
