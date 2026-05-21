import type { CompareResult } from "@/lib/api";
import { parseFrontmatterRows } from "@/lib/workbench";

function markdownCell(value: string) {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
}

function slugFileName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "compare-export";
}

function sectionMap(content: string) {
  const lines = content.split("\n");
  const sections = new Map<string, string>();
  let current = "(intro)";
  let body: string[] = [];
  const flush = () => {
    const value = body.join("\n").trim();
    if (value || !sections.has(current)) sections.set(current, value);
  };
  lines.forEach((line) => {
    const heading = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      flush();
      current = heading[2].trim();
      body = [line];
      return;
    }
    body.push(line);
  });
  flush();
  return sections;
}

function changedSections(panes: CompareResult["panes"]) {
  if (panes.length < 2) return [];
  const allTitles = new Set<string>();
  const byPane = panes.map((pane) => {
    const sections = sectionMap(pane.content);
    sections.forEach((_value, title) => allTitles.add(title));
    return sections;
  });
  return [...allTitles]
    .filter((title) => {
      const values = byPane.map((sections) => sections.get(title) || "");
      return new Set(values).size > 1;
    })
    .sort((a, b) => a.localeCompare(b));
}

function compareExportMarkdown(result: CompareResult) {
  const base = result.panes.find((pane) => pane.path === result.base_path) || result.panes[0];
  const changed = changedSections(result.panes);
  const lines = [
    `# Compare Export: ${result.name}`,
    "",
    "## Summary",
    "",
    `- Mode: ${result.mode}`,
    `- Base folder: ${base?.source || "(unknown)"}`,
    `- Base file: ${result.base_path}`,
    `- Compared folders: ${result.panes.map((pane) => pane.source).join(", ")}`,
    `- Missing files: ${result.missing.length}`,
    `- Changed sections: ${changed.length}`,
    "",
    "## Selected Files",
    "",
    "| Role | Folder | Path | Headings | Metadata Fields |",
    "|---|---|---|---:|---:|",
    ...result.panes.map((pane) => {
      const role = pane.path === result.base_path ? "Base" : "Compare";
      return `| ${role} | ${markdownCell(pane.source)} | ${markdownCell(pane.path)} | ${pane.headings.length} | ${parseFrontmatterRows(pane.frontmatter || "").length} |`;
    }),
    "",
  ];

  if (result.missing.length > 0) {
    lines.push("## Missing Files", "", "| Folder | Expected File |", "|---|---|");
    result.missing.forEach((missing) => lines.push(`| ${markdownCell(missing.source)} | ${markdownCell(missing.expected_name)} |`));
    lines.push("");
  }

  lines.push("## Changed Sections", "");
  if (changed.length > 0) {
    changed.forEach((title) => lines.push(`- ${title}`));
  } else {
    lines.push("No changed Markdown sections detected from heading boundaries.");
  }
  lines.push("");

  lines.push("## Metadata", "");
  result.panes.forEach((pane) => {
    lines.push(`### ${pane.source}: ${pane.path}`, "");
    const rows = parseFrontmatterRows(pane.frontmatter || "");
    if (rows.length === 0) {
      lines.push("No frontmatter metadata.", "");
      return;
    }
    lines.push("| Key | Value |", "|---|---|");
    rows.forEach((row) => lines.push(`| ${markdownCell(row.key)} | ${markdownCell(row.value)} |`));
    lines.push("");
  });

  if (result.mode === "diff" && result.content.trim()) {
    lines.push("## Diff", "", "```diff", result.content.trim(), "```", "");
  }

  lines.push("## Source Paths", "");
  result.panes.forEach((pane) => lines.push(`- ${pane.source}: ${pane.path}`));
  return `${lines.join("\n").trim()}\n`;
}

export function downloadCompareMarkdown(result: CompareResult) {
  const blob = new Blob([compareExportMarkdown(result)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${slugFileName(result.name)}-compare.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}
