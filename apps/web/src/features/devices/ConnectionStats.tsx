import type { ReactNode } from "react";

import { totalsOf } from "@/features/devices/deviceState";
import { bytes, count, plural, when } from "@/features/devices/format";
import type { LanStatus } from "@/features/devices/lanApi";

function Stat({ children, detail, name }: { children: ReactNode; detail: ReactNode; name: string }) {
  return (
    <div className="rounded-md border bg-background p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{name}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{children}</div>
      <div className="mt-1 text-xs tabular-nums text-muted-foreground">{detail}</div>
    </div>
  );
}

function Unit({ children }: { children: ReactNode }) {
  return <span className="text-sm font-medium text-muted-foreground">{children}</span>;
}

/** Four numbers about what the devices are doing. */
export function ConnectionStats({ lan, now }: { lan: LanStatus; now: number }) {
  const totals = totalsOf(lan.devices, now);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Stat
        detail={`${totals.active} active in the last minute · ${totals.ended} expired or removed`}
        name="Devices"
      >
        {totals.connected} <Unit>connected</Unit>
      </Stat>
      <Stat detail={`${plural(totals.requests, "request")} · ${bytes(totals.bytes)} sent`} name="Use">
        {count(totals.documents)} <Unit>document{totals.documents === 1 ? "" : "s"} opened</Unit>
      </Stat>
      <Stat detail={lan.started_at ? `on since ${when(lan.started_at)}` : "access is off"} name="Right now">
        {lan.open_connections} <Unit>open connection{lan.open_connections === 1 ? "" : "s"}</Unit>
      </Stat>
      <Stat
        detail={
          lan.last_refused
            ? `last: ${lan.last_refused.ip}, ${lan.last_refused.why}, ${when(lan.last_refused.at)}`
            : "none since the app started"
        }
        name="Turned away"
      >
        {count(lan.refused)} <Unit>request{lan.refused === 1 ? "" : "s"}</Unit>
      </Stat>
    </div>
  );
}
