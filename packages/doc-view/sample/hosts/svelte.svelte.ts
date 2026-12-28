import { mount, unmount } from "svelte";
import type { MountHost } from "./host";
import SvelteHost from "./SvelteHost.svelte";

export const mountSvelte: MountHost = (target, initial) => {
  const props = $state(initial);
  const component = mount(SvelteHost, { props, target });
  return { destroy: () => void unmount(component), update: (next) => void Object.assign(props, next) };
};
