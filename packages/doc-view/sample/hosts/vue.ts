import { createApp, h, shallowRef } from "vue";
import type { MountHost } from "./host";
import VueHost from "./VueHost.vue";

export const mountVue: MountHost = (target, initial) => {
  const props = shallowRef(initial);
  const app = createApp({ render: () => h(VueHost, props.value) });
  app.mount(target);
  return {
    destroy: () => app.unmount(),
    update: (next) => {
      props.value = { ...props.value, ...next };
    },
  };
};
