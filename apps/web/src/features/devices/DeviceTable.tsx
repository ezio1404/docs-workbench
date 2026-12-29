import { Button } from "@/components/ui/button";
import { canConnect, stateOf, totalsOf, type DeviceState } from "@/features/devices/deviceState";
import { bytes, count, span, when } from "@/features/devices/format";
import type { LanActionRequest, LanDevice } from "@/features/devices/lanApi";

type Act = (body: LanActionRequest) => void;

const TONE_CLASS: Record<DeviceState["tone"], string> = {
  active: "border-green-600/40 text-green-700 dark:text-green-400",
  connected: "border-sky-600/40 text-sky-700 dark:text-sky-400",
  ended: "border-border text-muted-foreground",
  removed: "border-red-600/40 text-red-700 dark:text-red-400",
};

function StateBadge({ state }: { state: DeviceState }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[state.tone]}`}>
      {state.label}
    </span>
  );
}

function expiryText(device: LanDevice, now: number): string {
  if (device.revoked_at) return `removed ${when(device.revoked_at)}`;
  if (canConnect(device, now)) return `in ${span(Date.parse(device.expires_at) - now)}`;
  return `ended ${when(device.expires_at)}`;
}

function DeviceRow({ act, device, now, working }: { act: Act; device: LanDevice; now: number; working: boolean }) {
  const remove = () => {
    if (window.confirm(`Remove "${device.name}"? It will have to scan a code again.`)) {
      act({ action: "revoke", id: device.id });
    }
  };
  return (
    <tr className="border-t">
      <td className="px-3 py-2">
        <span className="font-semibold">{device.name}</span>
        <div className="text-xs tabular-nums text-muted-foreground">{device.ip ?? ""}</div>
      </td>
      <td className="px-3 py-2">
        <StateBadge state={stateOf(device, now)} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">{when(device.paired_at)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">
        {device.last_seen_at ? `${span(now - Date.parse(device.last_seen_at))} ago` : "—"}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{count(device.documents)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{count(device.requests)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{bytes(device.bytes_sent)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">{expiryText(device, now)}</td>
      <td className="px-3 py-2 text-right">
        {canConnect(device, now) ? (
          <Button disabled={working} onClick={remove} size="sm" type="button" variant="ghost">
            Remove
          </Button>
        ) : null}
      </td>
    </tr>
  );
}

const COLUMNS = [
  { label: "Device" },
  { label: "State" },
  { label: "Connected" },
  { label: "Last seen" },
  { label: "Documents", numeric: true },
  { label: "Requests", numeric: true },
  { label: "Sent", numeric: true },
  { label: "Expires" },
];

/** One row per device that has scanned a code, newest first. */
export function DeviceTable({ act, devices, now, working }: { act: Act; devices: LanDevice[]; now: number; working: boolean }) {
  if (devices.length === 0) {
    return <p className="text-sm text-muted-foreground">No device has connected yet.</p>;
  }
  const totals = totalsOf(devices, now);
  return (
    <>
      <div className="overflow-x-auto rounded-md border bg-background">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-muted-foreground">
              {COLUMNS.map((column) => (
                <th className={`px-3 py-2 font-semibold ${column.numeric ? "text-right" : ""}`} key={column.label} scope="col">
                  {column.label}
                </th>
              ))}
              <th className="px-3 py-2" scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {devices.map((device) => (
              <DeviceRow act={act} device={device} key={device.id} now={now} working={working} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {totals.connected > 1 ? (
          <Button disabled={working} onClick={() => act({ action: "revoke-all" })} size="sm" type="button" variant="ghost">
            Remove every device
          </Button>
        ) : null}
        {totals.ended > 0 ? (
          <Button disabled={working} onClick={() => act({ action: "forget" })} size="sm" type="button" variant="ghost">
            Clear expired and removed
          </Button>
        ) : null}
      </div>
    </>
  );
}
