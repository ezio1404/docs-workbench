import type { DocAnnotation, DocInput, DocViewEventMap } from "../../src/doc-view";

export type HostState = {
  doc: DocInput;
  annotations: DocAnnotation[];
  activeMark: string | null;
  theme: "light" | "dark";
};

export type HostHandlers = {
  onRender: (event: DocViewEventMap["docrender"]) => void;
  onLink: (event: DocViewEventMap["doclink"]) => void;
  onSelect: (event: DocViewEventMap["docselect"]) => void;
  onMark: (event: DocViewEventMap["docmark"]) => void;
};

export type HostProps = HostState & HostHandlers;
export type Host = { update: (state: HostState) => void; destroy: () => void };
export type MountHost = (target: HTMLElement, props: HostProps) => Host;
