import { AccessCard } from "@/features/devices/AccessCard";
import { ConnectionStats } from "@/features/devices/ConnectionStats";
import { DeviceTable } from "@/features/devices/DeviceTable";
import { SharedFolders } from "@/features/devices/SharedFolders";
import { useLanAccess, useNow, useSavedFolders } from "@/features/devices/useLanAccess";
import { Empty, OpsPage } from "@/routes/IndexingRoute";

// Standalone operational page: open docs-workbench on a phone or tablet that is on
// the same network, by scanning a code. Only this PC can open the page; the relay
// refuses it for a device. How it works: docs/3-dev/phone-access.md.
export function DevicesRoute() {
  const { act, failure, status, working } = useLanAccess();
  const folders = useSavedFolders();
  const now = useNow();
  const lan = status.data;

  return (
    <OpsPage title="Devices" wide>
      <p className="text-sm text-muted-foreground">
        Open docs-workbench on a phone or tablet that is on the same network as this PC. A device gets in by scanning
        the code below, and only until its time runs out.
      </p>

      {failure ? (
        <p className="mt-3 rounded-md border border-red-600/40 px-3 py-2 text-sm text-red-700 dark:text-red-400" role="alert">
          {failure}
        </p>
      ) : null}

      {status.isLoading ? (
        <div className="mt-4">
          <Empty>Loading…</Empty>
        </div>
      ) : status.isError || !lan ? (
        <div className="mt-4">
          <Empty tone="error">{status.error instanceof Error ? status.error.message : "Could not read the status."}</Empty>
        </div>
      ) : (
        <div className="mt-4 space-y-6">
          {lan.page_served ? null : (
            <p className="rounded-md border border-amber-600/40 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              Only the API is running here (development mode), so a device would get no page. Start the built app to use
              this: <code>./docs-workbench.sh lite</code>.
            </p>
          )}
          <AccessCard act={act} lan={lan} now={now} working={working} />
          <SharedFolders
            act={act}
            disabled={working}
            isLoading={folders.isLoading}
            saved={folders.data?.paths ?? []}
            sharedRoots={lan.shared_roots}
          />

          <section>
            <h2 className="mb-2 text-sm font-semibold">Connections</h2>
            <ConnectionStats lan={lan} now={now} />
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold">Each device</h2>
            <DeviceTable act={act} devices={lan.devices} now={now} working={working} />
          </section>

          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer">If the phone cannot open the page</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Check that the phone is on the same Wi-Fi as this PC, not on mobile data or a guest network.</li>
              <li>
                The firewall has to let other devices reach port {lan.port} on this PC. If Windows asks whether to allow
                Python, say yes for private networks.
              </li>
              <li>
                Some routers stop devices on the same Wi-Fi from reaching each other (&quot;client isolation&quot;).
                That is set on the router.
              </li>
            </ul>
          </details>
        </div>
      )}
    </OpsPage>
  );
}
