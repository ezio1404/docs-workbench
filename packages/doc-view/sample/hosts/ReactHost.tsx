import type { DetailedHTMLProps, HTMLAttributes } from "react";
import type { DocViewElement } from "../../src/doc-view";
import type { HostProps, HostState } from "./host";

export function ReactHost({ onLink, onMark, onRender, onSelect, ...state }: HostProps) {
  return (
    <doc-view
      {...state}
      ondocrender={onRender}
      ondoclink={onLink}
      ondocselect={onSelect}
      ondocmark={onMark}
    />
  );
}

type DocViewProps = DetailedHTMLProps<HTMLAttributes<DocViewElement>, DocViewElement> &
  HostState & {
    ondocrender?: HostProps["onRender"];
    ondoclink?: HostProps["onLink"];
    ondocselect?: HostProps["onSelect"];
    ondocmark?: HostProps["onMark"];
  };

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "doc-view": DocViewProps;
    }
  }
}
