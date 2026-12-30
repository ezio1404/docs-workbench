import { ACTIVE_WINDOW_MS } from "@/features/devices/constants";
import type { LanDevice } from "@/features/devices/lanApi";

export type DeviceState = { label: string; tone: "active" | "connected" | "ended" | "removed" };

/** True while the device's pass is still good. */
export function canConnect(device: LanDevice, now: number): boolean {
  return !device.revoked_at && Date.parse(device.expires_at) > now;
}

export function activeNow(device: LanDevice, now: number): boolean {
  return (
    canConnect(device, now) &&
    device.last_seen_at != null &&
    now - Date.parse(device.last_seen_at) < ACTIVE_WINDOW_MS
  );
}

export function stateOf(device: LanDevice, now: number): DeviceState {
  if (device.revoked_at) return { label: "Removed", tone: "removed" };
  if (!canConnect(device, now)) return { label: "Expired", tone: "ended" };
  return activeNow(device, now) ? { label: "Active now", tone: "active" } : { label: "Connected", tone: "connected" };
}

export function totalsOf(devices: LanDevice[], now: number) {
  return {
    connected: devices.filter((device) => canConnect(device, now)).length,
    active: devices.filter((device) => activeNow(device, now)).length,
    ended: devices.filter((device) => !canConnect(device, now)).length,
    documents: devices.reduce((sum, device) => sum + device.documents, 0),
    requests: devices.reduce((sum, device) => sum + device.requests, 0),
    bytes: devices.reduce((sum, device) => sum + device.bytes_sent, 0),
  };
}
