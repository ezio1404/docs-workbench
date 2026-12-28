import type { DocInput } from "../src/doc-view";
import layoutImage from "./docs/layout.svg?url";

const files = import.meta.glob<string>(
  ["./docs/*.md", "../../../tests/fixtures/markdown-vault/*.md", "../../../{README,GOALS,ROADMAP}.md"],
  { eager: true, import: "default", query: "?raw" },
);

/** Repo path to Markdown. The sample's own documents come first. */
export const contents = new Map(
  Object.entries(files)
    .map(([key, content]) => [key.replace("../../../", "").replace("./docs/", "sample/"), content] as const)
    .sort(([a], [b]) => Number(b.startsWith("sample/")) - Number(a.startsWith("sample/")) || a.localeCompare(b)),
);

export const START_PATH = "sample/start.md";

export function documentAt(path: string): DocInput {
  return {
    assets: { "sample/layout.svg": layoutImage },
    content: contents.get(path) ?? "",
    documents: [...contents.keys()],
    path,
  };
}
