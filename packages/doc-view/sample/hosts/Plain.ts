import type { MountHost } from "./host";

export const mountPlain: MountHost = (target, { onLink, onMark, onRender, onSelect, ...state }) => {
  const view = document.createElement("doc-view");
  view.addEventListener("docrender", onRender as EventListener);
  view.addEventListener("doclink", onLink as EventListener);
  view.addEventListener("docselect", onSelect as EventListener);
  view.addEventListener("docmark", onMark as EventListener);
  Object.assign(view, state);
  target.append(view);

  return { destroy: () => view.remove(), update: (next) => Object.assign(view, next) };
};
