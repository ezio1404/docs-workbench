import "../src/doc-view";
import "./sample.css";

import type { DocInput, DocSelection } from "../src/doc-view";
import { contents, documentAt, START_PATH } from "./documents";
import { HOSTS, type HostName } from "./hosts";
import type { Host, HostHandlers, HostState } from "./hosts/host";
import { loadNotes, saveNotes } from "./notes";
import { drawNotes, drawOutline } from "./panel";

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = element("stage");
const picker = element<HTMLSelectElement>("document");
const hostGroup = element("hosts");
const noteForm = element<HTMLFormElement>("note-form");
const comment = element<HTMLInputElement>("note-comment");
const themeToggle = element<HTMLInputElement>("dark");
const status = element("status");

const params = new URLSearchParams(location.search);
const isHost = (name: string | null): name is HostName => name !== null && Object.hasOwn(HOSTS, name);
const requestedDocument = params.get("doc") ?? START_PATH;

let hostName: HostName = isHost(params.get("host")) ? (params.get("host") as HostName) : "plain";
let state = stateFor(documentAt(contents.has(requestedDocument) ? requestedDocument : START_PATH));
let host: Host | null = null;
let selection: DocSelection | null = null;
let afterRender: (() => void) | null = null;

function stateFor(doc: DocInput): HostState {
  return { activeMark: null, annotations: loadNotes(doc.path), doc, theme: themeToggle.checked ? "dark" : "light" };
}

const view = () => stage.querySelector("doc-view");

const handlers: HostHandlers = {
  onLink: ({ detail }) => openDocument(detail.path, detail.heading),
  onMark: ({ detail }) => update({ activeMark: detail.id }),
  onRender: ({ detail }) => {
    drawOutline(element("outline"), detail.outline, (slug) => view()?.scrollToHeading(slug));
    drawNotes(element("notes"), state.annotations, state.activeMark, detail.missing, { onOpen: openNote, onRemove: removeNote });
    afterRender?.();
    afterRender = null;
  },
  onSelect: ({ detail }) => showNoteForm(detail),
};

function update(next: Partial<HostState>) {
  state = { ...state, ...next };
  host?.update(state);
}

function showNoteForm(next: DocSelection | null) {
  selection = next;
  noteForm.hidden = next === null;
  element("note-quote").textContent = next?.selected_text ?? "";
  if (next) comment.value = "";
}

function rememberAddress() {
  history.replaceState(null, "", `?${new URLSearchParams({ doc: state.doc.path, host: hostName })}`);
}

function openDocument(path: string, heading = "") {
  showNoteForm(null);
  status.textContent = "";
  afterRender = () => {
    if (!heading || !view()?.scrollToHeading(heading)) window.scrollTo({ top: 0 });
  };
  update(stateFor(documentAt(path)));
  picker.value = path;
  rememberAddress();
}

function openNote(id: string) {
  update({ activeMark: id });
  view()?.scrollToMark(id);
}

function changeNotes(annotations: HostState["annotations"], message: string) {
  const saved = saveNotes(state.doc.path, annotations);
  status.textContent = saved ? message : "This browser blocked saving. Highlights last until you close the page.";
  update({ annotations });
}

function removeNote(id: string) {
  changeNotes(state.annotations.filter((note) => note.id !== id), "Highlight removed.");
}

function mountHost(name: HostName) {
  const top = window.scrollY;
  hostName = name;
  host?.destroy();
  stage.replaceChildren();
  // A fresh target each time: React and Vue both expect to own theirs.
  const target = document.createElement("div");
  stage.append(target);
  afterRender = () => window.scrollTo({ top });
  host = HOSTS[name].mount(target, { ...state, ...handlers });
  const { code, file, label, language } = HOSTS[name];
  element("code-title").textContent = `How ${label === "Plain page" ? "a plain page" : label} uses it`;
  element("code").replaceChildren(
    Object.assign(document.createElement("doc-view"), {
      doc: { content: `\`\`\`${language}\n${code}\n\`\`\``, path: file },
      theme: state.theme,
    }),
  );
  rememberAddress();
}

function applyTheme() {
  const theme = themeToggle.checked ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  update({ theme });
  const code = element("code").querySelector("doc-view");
  if (code) code.theme = theme;
}

picker.append(...Array.from(contents.keys(), (path) => new Option(path, path)));
picker.value = state.doc.path;
picker.addEventListener("change", () => openDocument(picker.value));

element<HTMLInputElement>("file").addEventListener("change", async (event) => {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  contents.set(file.name, await file.text());
  if (![...picker.options].some((option) => option.value === file.name)) picker.append(new Option(file.name, file.name));
  openDocument(file.name);
  input.value = "";
});

for (const [name, { label }] of Object.entries(HOSTS)) {
  const radio = Object.assign(document.createElement("input"), { checked: name === hostName, name: "host", type: "radio", value: name });
  const option = document.createElement("label");
  option.append(radio, Object.assign(document.createElement("span"), { textContent: label }));
  hostGroup.append(option);
}
hostGroup.addEventListener("change", (event) => mountHost((event.target as HTMLInputElement).value as HostName));

noteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!selection) return;
  const note = { ...selection, comment: comment.value.trim(), id: crypto.randomUUID() };
  window.getSelection()?.removeAllRanges();
  showNoteForm(null);
  changeNotes([...state.annotations, note], "Highlight added.");
});
noteForm.addEventListener("keydown", (event) => event.key === "Escape" && showNoteForm(null));
element("note-cancel").addEventListener("click", () => showNoteForm(null));

themeToggle.checked = matchMedia("(prefers-color-scheme: dark)").matches;
themeToggle.addEventListener("change", applyTheme);
applyTheme();
mountHost(hostName);
