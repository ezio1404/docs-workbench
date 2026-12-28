import "../src/doc-view";
import type { DocAnnotation, DocOutlineItem, DocSelection } from "../src/doc-view";
import { documentAt } from "../sample/documents";
import { HOSTS } from "../sample/hosts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const failures: string[] = [];
const expect = (name: string, ok: unknown) => void (ok || failures.push(name));
const stage = document.getElementById("stage") as HTMLElement;
const htmlByHost = new Map<string, string>();

async function checkHost(name: string, mount: (typeof HOSTS)["plain"]["mount"]) {
  const seen = { heading: "", link: "", mark: "", missing: [] as string[], outline: [] as DocOutlineItem[] };
  let selection: DocSelection | null = null;
  const target = document.createElement("div");
  stage.replaceChildren(target);
  const doc = documentAt("sample/start.md");
  const start = { activeMark: null, annotations: [] as DocAnnotation[], doc, theme: "light" as const };
  const host = mount(target, {
    ...start,
    onLink: ({ detail }) => Object.assign(seen, { heading: detail.heading, link: detail.path }),
    onMark: ({ detail }) => Object.assign(seen, { mark: detail.id }),
    onRender: ({ detail }) => Object.assign(seen, detail),
    onSelect: ({ detail }) => void (selection = detail),
  });
  await wait(60);
  const view = target.querySelector("doc-view")!;
  const say = (what: string) => `${name}: ${what}`;

  expect(say("frontmatter is hidden"), !view.textContent?.includes("title: One document"));
  expect(say("outline"), seen.outline.map((item) => item.slug).join() === "one-document-any-framework,try-it,who-does-what");
  expect(say("image address comes from the host"), view.querySelector("img")?.src.endsWith("layout.svg") || view.querySelector("img")?.src.startsWith("data:"));
  expect(say("missing link is marked"), view.querySelectorAll(".markdown-unresolved").length === 1);

  const cell = [...view.querySelectorAll("td")].find((item) => item.textContent?.startsWith("Loads files"))!;
  getSelection()?.selectAllChildren(cell);
  await wait(200);
  const picked = selection as DocSelection | null;
  expect(say("selection is reported"), picked?.selected_text === cell.textContent && picked?.heading_slug === "who-does-what");
  getSelection()?.removeAllRanges();

  const gone = { end_offset: 9, id: "gone", selected_text: "not in this document", start_offset: 0 };
  host.update({ ...start, activeMark: "n1", annotations: [{ ...picked!, id: "n1" }, gone] });
  await wait(60);
  const mark = view.querySelector<HTMLElement>("mark[data-annotation-id=n1]");
  expect(say("highlight is drawn where it was selected"), mark?.closest("td")?.textContent === picked?.selected_text && mark?.textContent === picked?.selected_text);
  expect(say("the same document is not drawn again"), cell.isConnected);
  expect(say("active highlight"), mark?.classList.contains("reader-highlight-active"));
  expect(say("lost highlight is reported"), seen.missing.join() === "gone");
  mark?.click();
  expect(say("highlight click"), seen.mark === "n1");
  view.querySelector<HTMLElement>('[data-doc-path="sample/more.md"]')?.click();
  expect(say("link click"), seen.link === "sample/more.md" && seen.heading === "code");
  htmlByHost.set(name, view.innerHTML);

  host.update({ ...start, doc: documentAt("sample/more.md"), theme: "dark" });
  await wait(60);
  expect(say("second document replaces the first"), view.querySelector("h1")?.textContent === "The second document" && !view.querySelector("mark"));
  expect(say("underlined and quoted headings are in the outline"), seen.outline.length === 6);
  expect(say("theme"), view.getAttribute("theme") === "dark");
  host.destroy();
  expect(say("leaves nothing behind"), !target.querySelector("doc-view"));
}

async function checkEdges() {
  const view = document.createElement("doc-view");
  stage.replaceChildren(view);
  view.doc = { content: "", path: "empty.md" };
  await wait(20);
  expect("empty document says so", view.textContent === "This document is empty.");
  view.doc = { content: '<img src=x onerror="window.hacked=1">\n\n[x](javascript:window.hacked=1)', path: "bad.md" };
  await wait(60);
  expect("scripts in a document do not run", !("hacked" in window) && !view.querySelector("img, [onerror], [href^=javascript]"));
}

try {
  for (const [name, { mount }] of Object.entries(HOSTS)) await checkHost(name, mount);
  await checkEdges();
  expect("all frameworks show the same document", htmlByHost.size === 4 && new Set(htmlByHost.values()).size === 1);
} catch (error) {
  failures.push(String((error as Error).stack));
}
document.getElementById("result")!.textContent = `RESULT ${JSON.stringify(failures)}`;
