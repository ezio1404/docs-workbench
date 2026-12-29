import type { components } from "@/lib/generated/api-types";
import { openApiJson } from "@/lib/openapiClient";

type Schema = components["schemas"];

export type LanStatus = Schema["LanStatus"];
export type LanDevice = Schema["LanDevice"];
export type LanActionRequest = Schema["LanActionRequest"];

/** What the Devices page shows. Only this PC may ask. */
export function getLanStatus(init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/lan", { signal: init?.signal ?? undefined }) as Promise<LanStatus>;
}

/** One action from the Devices page. Answers with the status after it. */
export function sendLanAction(body: LanActionRequest) {
  return openApiJson("post", "/api/lan", { body }) as Promise<LanStatus>;
}
