// Bionic reading: bold the leading letters of each word to create fixation
// points that guide the eye and let the reader skim faster. This is NOT a font
// — no font can bold word *prefixes* — it's a markup transform over the already
// sanitized reading HTML. Code/identifiers are left intact (skipped tags).

const SKIP_TAGS = new Set(["CODE", "PRE", "KBD", "SAMP", "SCRIPT", "STYLE"]);
const WORD_RE = /[\p{L}\p{N}]+/u;
const FULL_WORD_RE = /^[\p{L}\p{N}]+$/u;
const WORD_SPLIT_RE = /([\p{L}\p{N}]+)/u;

// How many leading characters to bold. ~40% reads well; tiny words get one.
function boldLength(len: number): number {
  return len <= 3 ? 1 : Math.ceil(len * 0.4);
}

function inSkippedElement(node: Node): boolean {
  let el = node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    el = el.parentElement;
  }
  return false;
}

export function applyBionicReading(html: string): string {
  // Node/SSR (e.g. prerender on the server) has no DOMParser: no-op there.
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (inSkippedElement(node)) return NodeFilter.FILTER_REJECT;
      return WORD_RE.test(node.nodeValue ?? "") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });

  const targets: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    targets.push(node as Text);
  }

  for (const textNode of targets) {
    const frag = doc.createDocumentFragment();
    for (const part of (textNode.nodeValue ?? "").split(WORD_SPLIT_RE)) {
      if (!part) continue;
      if (FULL_WORD_RE.test(part)) {
        const cut = boldLength(part.length);
        const bold = doc.createElement("b");
        bold.className = "bionic";
        bold.textContent = part.slice(0, cut);
        frag.appendChild(bold);
        if (cut < part.length) frag.appendChild(doc.createTextNode(part.slice(cut)));
      } else {
        frag.appendChild(doc.createTextNode(part));
      }
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }

  return doc.body.innerHTML;
}
