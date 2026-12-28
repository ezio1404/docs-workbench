import { createRoot } from "react-dom/client";
import type { MountHost } from "./host";
import { ReactHost } from "./ReactHost";

export const mountReact: MountHost = (target, initial) => {
  const root = createRoot(target);
  let props = initial;
  root.render(<ReactHost {...props} />);
  return {
    destroy: () => root.unmount(),
    update: (next) => {
      props = { ...props, ...next };
      root.render(<ReactHost {...props} />);
    },
  };
};
