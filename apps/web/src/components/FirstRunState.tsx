import { Folder, RefreshCw, ScanLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ScanStatus } from "@/lib/workbench";

export function FirstRunState({
  pathInput,
  scanStatus,
  onPickFolder,
  onScan,
}: {
  pathInput: string;
  scanStatus: ScanStatus;
  onPickFolder: () => void;
  onScan: () => void;
}) {
  const selected = pathInput.trim();
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-2xl items-center justify-center">
      <section className="w-full rounded-md border border-dashed bg-background p-6">
        <div className="text-lg font-semibold">Open a local docs workspace</div>
        <div className="mt-2 text-sm text-muted-foreground">
          {selected ? `Selected folder: ${selected}` : "Choose a project folder, docs folder, or ai_docs folder to start."}
        </div>
        <div className="mt-1 text-sm text-muted-foreground">Scan status: {scanStatus}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onPickFolder}>
            <Folder className="h-4 w-4" />
            Get folder path
          </Button>
          <Button disabled={!selected || scanStatus === "scanning"} onClick={onScan}>
            {scanStatus === "scanning" ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
            Scan
          </Button>
        </div>
      </section>
    </div>
  );
}
