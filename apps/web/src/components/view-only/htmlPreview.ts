import { assetUrl, getHtmlStylesheetMap } from "@/lib/api";
import { resolveDocumentPath, type MarkdownRenderContext } from "@/lib/markdown/shared";

const HTML_IMAGE_ASSET_EXTENSIONS = new Set([".avif", ".gif", ".jpeg", ".jpg", ".png", ".svg", ".webp"]);
const HTML_STYLESHEET_EXTENSIONS = new Set([".css"]);
const CSS_URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
const CSS_IMPORT_RE = /@import\s+(?:url\()?[^;]+;/gi;
const CSS_FONT_FACE_RE = /@font-face\s*\{[^}]*\}/gi;
const CSS_SOURCEMAP_RE = /\/\*#\s*sourceMappingURL=[\s\S]*?\*\//gi;

function firstUrlDelimiterIndex(value: string) {
  const indexes = [value.indexOf("?"), value.indexOf("#")].filter((index) => index >= 0);
  return indexes.length ? Math.min(...indexes) : -1;
}

function stripUrlDecorations(value: string) {
  const index = firstUrlDelimiterIndex(value);
  return index >= 0 ? value.slice(0, index) : value;
}

function decodePathSegment(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch (_error) {
    return segment;
  }
}

function isProtocolOrRemoteUrl(value: string) {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//");
}

function isSafeInlineImageUrl(value: string) {
  return value.trim().toLowerCase().startsWith("data:image/");
}

function extensionForPath(path: string) {
  const cleanPath = stripUrlDecorations(path).toLowerCase();
  const index = cleanPath.lastIndexOf(".");
  return index >= 0 ? cleanPath.slice(index) : "";
}

function resolveVaultRelativeUrl(basePath: string, value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("#") || isProtocolOrRemoteUrl(trimmed)) return null;

  const pathPart = stripUrlDecorations(trimmed);
  if (!pathPart) return null;

  const baseParts = basePath.split("/").slice(0, -1);
  const rawParts = pathPart.startsWith("/")
    ? pathPart.replace(/^\/+/, "").split("/")
    : [...baseParts, ...pathPart.split("/")];
  const resolved: string[] = [];

  for (const rawPart of rawParts) {
    const part = decodePathSegment(rawPart.trim());
    if (!part || part === ".") continue;
    if (part === "..") {
      if (resolved.length === 0) return null;
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }

  return resolved.length ? resolved.join("/") : null;
}

function htmlPreviewCsp(assetOrigin: string) {
  const assetSource = assetOrigin ? ` ${assetOrigin}` : "";
  return [
    "default-src 'none'",
    `img-src data: blob:${assetSource}`,
    "style-src 'unsafe-inline'",
    "font-src 'none'",
    "script-src 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
}

function assetOrigin(vaultId: string) {
  try {
    return new URL(assetUrl(vaultId, "__docs_workbench_asset_origin__"), window.location.href).origin;
  } catch (_error) {
    return window.location.origin;
  }
}

function rewriteCssUrls(css: string, cssPath: string, vaultId: string) {
  return css
    // Remote web fonts are blocked by the preview CSP (font-src 'none'); drop the
    // @font-face rules so each one does not log a blocked-font console error.
    .replace(CSS_FONT_FACE_RE, "")
    // Inline <style> cannot resolve a stylesheet's sourcemap (connect-src 'none').
    .replace(CSS_SOURCEMAP_RE, "")
    .replace(CSS_IMPORT_RE, "/* blocked @import */")
    .replace(CSS_URL_RE, (match, _quote: string, rawValue: string) => {
    const value = rawValue.trim();
    if (!value || isSafeInlineImageUrl(value)) return match;

    const relPath = resolveVaultRelativeUrl(cssPath, value);
    if (!relPath || !HTML_IMAGE_ASSET_EXTENSIONS.has(extensionForPath(relPath))) {
      return 'url("about:blank")';
    }

    return `url("${assetUrl(vaultId, relPath)}")`;
  });
}

function rewriteAssetAttribute(
  element: Element,
  attributeName: string,
  basePath: string,
  vaultId: string,
  allowedExtensions: Set<string>,
) {
  const value = element.getAttribute(attributeName);
  if (!value) return;
  if (isSafeInlineImageUrl(value)) return;

  const relPath = resolveVaultRelativeUrl(basePath, value);
  if (!relPath || !allowedExtensions.has(extensionForPath(relPath))) {
    element.setAttribute(`data-blocked-${attributeName}`, value);
    element.removeAttribute(attributeName);
    return;
  }

  element.setAttribute(attributeName, assetUrl(vaultId, relPath));
}

async function loadSnapshotStylesheetMap(documentPath: string, vaultId: string) {
  try {
    const result = await getHtmlStylesheetMap(vaultId, documentPath);
    return new Map(result.stylesheets.map((entry) => [entry.href, entry.local_path]));
  } catch (_error) {
    return new Map<string, string>();
  }
}

async function inlineHtmlStylesheets(doc: Document, documentPath: string, vaultId: string) {
  const links = Array.from(doc.querySelectorAll<HTMLLinkElement>("link[rel~='stylesheet'][href]"));
  if (links.length === 0) return;

  // Page snapshots keep the original site stylesheet href in <link> but ship the
  // CSS as a local asset; the capture tool's stylesheets.index.json maps the
  // original href -> the downloaded local_path. Prefer that mapping, then fall
  // back to resolving the href as a vault-relative path.
  const localByHref = await loadSnapshotStylesheetMap(documentPath, vaultId);

  await Promise.all(
    links.map(async (link) => {
      const href = link.getAttribute("href") || "";
      const mappedLocal = localByHref.get(href);
      const relPath = resolveVaultRelativeUrl(documentPath, mappedLocal ?? href);
      if (!relPath || !HTML_STYLESHEET_EXTENSIONS.has(extensionForPath(relPath))) {
        link.remove();
        return;
      }

      try {
        const response = await fetch(assetUrl(vaultId, relPath));
        if (!response.ok) throw new Error(response.statusText || "Could not load stylesheet");
        const css = await response.text();
        const style = doc.createElement("style");
        style.dataset.source = relPath;
        style.textContent = rewriteCssUrls(css, relPath, vaultId);
        link.replaceWith(style);
      } catch (_error) {
        link.remove();
      }
    }),
  );
}

function htmlDocumentLinkTarget(href: string, documentPath: string, markdownContext?: MarkdownRenderContext) {
  if (!markdownContext) return null;
  const relPath = resolveVaultRelativeUrl(documentPath, href);
  if (!relPath) return null;
  return resolveDocumentPath(relPath, { ...markdownContext, currentPath: documentPath });
}

export async function buildHtmlPreviewSource(
  html: string,
  documentPath: string,
  vaultId: string,
  markdownContext?: MarkdownRenderContext,
) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  doc.querySelectorAll("script, iframe, object, embed, base").forEach((element) => element.remove());
  Array.from(doc.querySelectorAll("meta")).forEach((meta) => {
    if (meta.httpEquiv.toLowerCase() === "content-security-policy") meta.remove();
  });

  const csp = doc.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = htmlPreviewCsp(assetOrigin(vaultId));
  doc.head.prepend(csp);

  const viewport = doc.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  doc.head.prepend(viewport);

  const previewStyle = doc.createElement("style");
  previewStyle.textContent = "html,body{min-height:100%;}img,svg,canvas{max-width:100%;}";
  doc.head.prepend(previewStyle);

  doc.querySelectorAll<HTMLElement>("*").forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      if (attribute.name.toLowerCase().startsWith("on")) element.removeAttribute(attribute.name);
    });
  });

  doc.querySelectorAll("form").forEach((form) => {
    form.removeAttribute("action");
    form.removeAttribute("method");
    form.setAttribute("data-docs-workbench-form-disabled", "true");
  });

  await inlineHtmlStylesheets(doc, documentPath, vaultId);

  doc.querySelectorAll("link[href]").forEach((element) => element.remove());
  doc.querySelectorAll("[srcset]").forEach((element) => element.removeAttribute("srcset"));
  doc
    .querySelectorAll("img[src], source[src]")
    .forEach((element) => rewriteAssetAttribute(element, "src", documentPath, vaultId, HTML_IMAGE_ASSET_EXTENSIONS));
  doc
    .querySelectorAll("video[poster]")
    .forEach((element) => rewriteAssetAttribute(element, "poster", documentPath, vaultId, HTML_IMAGE_ASSET_EXTENSIONS));
  doc.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href") || "";
    if (href.trim().startsWith("#")) return;
    const documentTarget = htmlDocumentLinkTarget(href, documentPath, markdownContext);
    if (documentTarget) {
      anchor.setAttribute("data-docs-workbench-document-path", documentTarget);
      anchor.setAttribute("href", "#");
      anchor.removeAttribute("target");
      anchor.removeAttribute("download");
      anchor.setAttribute("rel", "noreferrer");
      return;
    }
    anchor.setAttribute("data-blocked-href", href);
    anchor.setAttribute("href", "#");
    anchor.setAttribute("rel", "noreferrer");
  });

  return `<!doctype html>${doc.documentElement.outerHTML}`;
}
