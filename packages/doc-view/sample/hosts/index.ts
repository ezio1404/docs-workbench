import type { MountHost } from "./host";
import { mountPlain } from "./Plain";
import plainCode from "./Plain.ts?raw";
import { mountReact } from "./react";
import reactCode from "./ReactHost.tsx?raw";
import { mountSvelte } from "./svelte.svelte";
import svelteCode from "./SvelteHost.svelte?raw";
import { mountVue } from "./vue";
import vueCode from "./VueHost.vue?raw";

export type HostName = "plain" | "svelte" | "vue" | "react";
type HostEntry = { label: string; mount: MountHost; file: string; language: string; code: string };

export const HOSTS: Record<HostName, HostEntry> = {
  plain: { code: plainCode, file: "Plain.ts", label: "Plain page", language: "ts", mount: mountPlain },
  svelte: { code: svelteCode, file: "SvelteHost.svelte", label: "Svelte", language: "html", mount: mountSvelte },
  vue: { code: vueCode, file: "VueHost.vue", label: "Vue", language: "html", mount: mountVue },
  react: { code: reactCode.split("type DocViewProps")[0].trimEnd(), file: "ReactHost.tsx", label: "React", language: "tsx", mount: mountReact },
};
