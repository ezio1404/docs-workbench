import { readFileSync } from "node:fs";
import postcss from "postcss";

const ID = "virtual:document.css";
const TAG = "doc-view";
const KEEP = /\.(markdown-|reader-highlight|obsidian-)/;
const SKIP = /diagram|markdown-chat-body|:root|\.dark/;
const THEME_SCOPE = { ":root": TAG, ".dark": `${TAG}[theme="dark"]` };

/**
 * Take the document rules out of the app's stylesheet and scope them to the element, so there is
 * one copy of the styles and a host page's own variables and classes are left alone.
 */
export function extractDocumentCss(css) {
  const root = postcss.parse(css);
  const seen = new Set();
  root.walkRules((rule) => {
    const scope = THEME_SCOPE[rule.selector];
    if (scope && !seen.has(scope)) {
      seen.add(scope);
      rule.selector = scope;
      return;
    }
    const selectors = rule.selectors.filter((selector) => KEEP.test(selector) && !SKIP.test(selector));
    if (selectors.length === 0) rule.remove();
    else rule.selectors = selectors.map((selector) => `${TAG} ${selector}`);
  });
  const scoped = postcss.root();
  for (const node of root.nodes) {
    if (node.type === "rule") scoped.append(node.clone());
    if (node.type !== "atrule") continue;
    // Tailwind's `@layer base` would lose to a host's plain CSS, so its rules are lifted out.
    if (node.name === "layer") node.each((child) => child.type === "rule" && scoped.append(child.clone()));
    if (node.name === "media" && node.nodes?.length) scoped.append(node.clone());
  }
  if (seen.size !== 2) throw new Error("index.css no longer has the :root and .dark token tables");
  return scoped.toString();
}

/** Vite plugin: `import "virtual:document.css"`. */
export function documentCss(source) {
  return {
    name: "document-css",
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      this.addWatchFile(source);
      return extractDocumentCss(readFileSync(source, "utf8"));
    },
  };
}
