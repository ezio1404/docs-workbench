import { FolderPlus } from "lucide-react";

import { AddVaultDialog } from "@/components/AddVaultDialog";
import { Button } from "@/components/ui/button";
import type { PathEntry } from "@/lib/api";
import type { ScanStatus } from "@/lib/workbench";

export function FirstRunState({
  pathInput,
  setPathInput,
  scanStatus,
  onPickFolder,
  pickingFolder,
  preferAiDocs,
  setPreferAiDocs,
  onScan,
  validPaths,
}: {
  pathInput: string;
  setPathInput: (value: string) => void;
  scanStatus: ScanStatus;
  onPickFolder: () => void;
  pickingFolder: boolean;
  preferAiDocs: boolean;
  setPreferAiDocs: (value: boolean) => void;
  onScan: () => void;
  validPaths: PathEntry[];
}) {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-2xl items-center justify-center">
      <section className="w-full rounded-md border border-dashed bg-background p-6 text-center">
        <div className="text-lg font-semibold">Open a local docs workspace</div>
        <div className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Choose a project folder, docs folder, or ai_docs folder to start reading, searching, and comparing your
          documents.
        </div>
        <div className="mt-5 flex justify-center">
          <AddVaultDialog
            pathInput={pathInput}
            setPathInput={setPathInput}
            onPickFolder={onPickFolder}
            pickingFolder={pickingFolder}
            preferAiDocs={preferAiDocs}
            setPreferAiDocs={setPreferAiDocs}
            onScan={onScan}
            scanStatus={scanStatus}
            validPaths={validPaths}
            trigger={
              <Button className="h-10 px-5">
                <FolderPlus className="h-4 w-4" />
                Add a workspace
              </Button>
            }
          />
        </div>
      </section>
    </div>
  );
}
