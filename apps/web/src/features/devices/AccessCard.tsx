import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { hoursLabel, plural, span } from "@/features/devices/format";
import type { LanActionRequest, LanStatus } from "@/features/devices/lanApi";
import { QrCode } from "@/features/devices/QrCode";

type Act = (body: LanActionRequest) => void;

/** Shown while access is off: why, and the button that turns it on. */
function AccessOff({ act, lan, working }: { act: Act; lan: LanStatus; working: boolean }) {
  const nothingShared = lan.shared_roots.length === 0;
  return (
    <section className="rounded-md border bg-background p-4">
      <p className="text-sm">
        <strong>Access from other devices is off.</strong> docs-workbench can only be opened on this PC.
      </p>
      {lan.off_reason ? <p className="mt-1 text-sm text-muted-foreground">{lan.off_reason}</p> : null}
      {lan.error ? <p className="mt-1 text-sm text-red-600">{lan.error}</p> : null}
      <Button className="mt-3" disabled={working || nothingShared} onClick={() => act({ action: "on" })} type="button">
        Turn on and show a code
      </Button>
      {nothingShared ? (
        <p className="mt-2 text-xs text-muted-foreground">Tick at least one folder below first.</p>
      ) : null}
    </section>
  );
}

function Setting({ children, label }: { children: ReactNode; label: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

function Rights({ act, lan, working }: { act: Act; lan: LanStatus; working: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      <label className="inline-flex items-center gap-1.5">
        <input checked disabled readOnly type="checkbox" />
        Read
      </label>
      <label className="inline-flex items-center gap-1.5">
        <input
          checked={lan.rights.ask}
          disabled={working || lan.rights.change}
          onChange={(event) => act({ action: "ask", allow: event.currentTarget.checked })}
          type="checkbox"
        />
        Ask AI
      </label>
      <label className="inline-flex items-center gap-1.5">
        <input
          checked={lan.rights.change}
          disabled={working}
          onChange={(event) => act({ action: "change", allow: event.currentTarget.checked })}
          type="checkbox"
        />
        Edit, annotate and bookmark
      </label>
    </div>
  );
}

/** Shown while access is on: the code to scan and the switches. */
function AccessOn({ act, lan, now, working }: { act: Act; lan: LanStatus; now: number; working: boolean }) {
  const codeLeft = lan.code ? Date.parse(lan.code.expires_at) - now : 0;
  return (
    <section className="grid gap-6 rounded-md border bg-background p-4 sm:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-[15rem] text-center">
        {lan.pair_url && codeLeft > 0 ? (
          <>
            <QrCode label="Code to open docs-workbench on a phone or tablet" text={lan.pair_url} />
            <p className="mt-2 text-xs tabular-nums text-muted-foreground">Code expires in {span(codeLeft)}</p>
          </>
        ) : (
          <div className="rounded-md border border-dashed px-3 py-10">
            <p className="text-sm">The code has expired.</p>
            <Button className="mt-3" disabled={working} onClick={() => act({ action: "code" })} type="button">
              Show a new code
            </Button>
          </div>
        )}
      </div>
      <div className="min-w-0 text-sm">
        <p>
          <strong>Scan this with the phone&apos;s or tablet&apos;s camera.</strong> The device must be on the same
          network as this PC.
        </p>
        <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[max-content_minmax(0,1fr)]">
          <Setting label="Address">
            <span className="font-mono text-xs">{lan.address}</span>{" "}
            <span className="text-xs text-muted-foreground">({lan.network?.name})</span>
          </Setting>
          <Setting label="This code">
            {lan.code ? (
              <>
                lasts {lan.code_minutes} minutes · used by {plural(lan.code.uses, "device")}{" "}
                <Button disabled={working} onClick={() => act({ action: "code" })} size="sm" type="button" variant="ghost">
                  New code
                </Button>
              </>
            ) : (
              "expired"
            )}
          </Setting>
          <Setting label="A device stays connected for">
            <select
              className="rounded-md border bg-background px-2 py-1"
              disabled={working}
              onChange={(event) => act({ action: "hours", hours: Number(event.currentTarget.value) })}
              value={lan.session_hours}
            >
              {lan.session_hour_choices.map((hours) => (
                <option key={hours} value={hours}>
                  {hoursLabel(hours)}
                </option>
              ))}
            </select>{" "}
            <span className="text-xs text-muted-foreground">applies to the next device that scans</span>
          </Setting>
          <Setting label="What a device may do">
            <Rights act={act} lan={lan} working={working} />
            <p className="mt-1 text-xs text-muted-foreground">
              Asking runs the AI tools on this PC with your sign-ins, the same as asking here.
            </p>
          </Setting>
        </dl>
        <Button className="mt-4" disabled={working} onClick={() => act({ action: "off" })} type="button" variant="secondary">
          Turn off
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          The pages are sent over this network without encryption, so use it on a network you trust. Access turns
          itself off when the code and every device have expired.
        </p>
      </div>
    </section>
  );
}

/** The top of the Devices page: off with a button, or on with the code. */
export function AccessCard(props: { act: Act; lan: LanStatus; now: number; working: boolean }) {
  return props.lan.on ? <AccessOn {...props} /> : <AccessOff {...props} />;
}
