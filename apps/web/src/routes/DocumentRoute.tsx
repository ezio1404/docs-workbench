import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { getDocumentDetailById } from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import { Empty, OpsPage } from "@/routes/IndexingRoute";

// Standalone operational page (BE/DB Phase 1.1): document metadata by stable id.
// The id is self-contained (carries the signed vault identity), so this page
// needs no active-vault lookup — it queries `/api/documents/{id}` directly.
export function DocumentRoute() {
  const { documentId } = useParams({ strict: false });
  const query = useQuery({
    queryKey: qk.documents.byId(documentId ?? ""),
    queryFn: ({ signal }) => getDocumentDetailById(documentId as string, { signal }),
    enabled: Boolean(documentId),
  });

  const detail = query.data;
  return (
    <OpsPage title="Document">
      {!documentId ? (
        <Empty tone="error">Missing document id.</Empty>
      ) : query.isLoading ? (
        <Empty>Loading document…</Empty>
      ) : query.isError ? (
        <Empty tone="error">{(query.error as Error).message}</Empty>
      ) : detail ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{detail.summary.display_title}</h2>
            <p className="break-all font-mono text-xs text-muted-foreground">{detail.summary.path}</p>
          </div>
          <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-sm">
            <Row label="Source">{detail.summary.source}</Row>
            <Row label="Renderer">{detail.summary.renderer}</Row>
            <Row label="Extension">{detail.summary.extension || "—"}</Row>
            <Row label="Lines">{detail.summary.line_count}</Row>
            <Row label="Size">{detail.size} bytes</Row>
            <Row label="Version token">
              <code className="break-all text-xs text-muted-foreground">{detail.version_token || "—"}</code>
            </Row>
          </dl>
          {detail.summary.headings.length > 0 ? (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Headings ({detail.summary.headings.length})
              </h3>
              <ul className="space-y-1 text-sm">
                {detail.summary.headings.map((h) => (
                  <li key={`${h.line}-${h.slug}`} style={{ paddingLeft: `${(h.level - 1) * 0.75}rem` }}>
                    <span className="text-muted-foreground">{h.line}</span>{" "}
                    <span className="font-medium">{h.title}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </OpsPage>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </>
  );
}
