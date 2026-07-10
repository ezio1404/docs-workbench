import { FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ViewerState } from "@/components/view-only/types";
import type { ReadResult } from "@/lib/api";
import { cn } from "@/lib/utils";

const SHEET_MAX_ROWS = 200;
const SHEET_MAX_COLS = 50;

function spreadsheetDateLabel(value: Date) {
  // An invalid default locale (e.g. en-US@posix under a POSIX LANG) makes
  // toLocaleDateString throw and kills the whole viewer render — fall back.
  try {
    return value.toLocaleDateString();
  } catch {
    return value.toISOString().slice(0, 10);
  }
}

function SpreadsheetValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground/70" />;
  if (value instanceof Date) return <>{spreadsheetDateLabel(value)}</>;
  return <>{String(value)}</>;
}

export function SpreadsheetViewer({ document, fileUrl }: { document: ReadResult; fileUrl: string }) {
  const [state, setState] = useState<ViewerState>({ status: "loading", message: "Loading spreadsheet..." });
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [activeSheet, setActiveSheet] = useState("");

  useEffect(() => {
    let cancelled = false;
    setWorkbook(null);
    setActiveSheet("");
    setState({ status: "loading", message: "Loading spreadsheet..." });

    const load = async () => {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(response.statusText || "Could not load spreadsheet");
      const data = await response.arrayBuffer();
      const nextWorkbook = XLSX.read(data, { cellDates: true, raw: false, type: "array" });
      if (cancelled) return;
      setWorkbook(nextWorkbook);
      setActiveSheet(nextWorkbook.SheetNames[0] || "");
      setState({ status: "ready", message: "" });
    };

    void load().catch((error) => {
      if (cancelled) return;
      setState({ status: "error", message: error instanceof Error ? error.message : "Could not open spreadsheet" });
    });

    return () => {
      cancelled = true;
    };
  }, [fileUrl]);

  const sheetModel = useMemo(() => {
    const sheet = activeSheet ? workbook?.Sheets[activeSheet] : null;
    const ref = sheet?.["!ref"];
    if (!sheet || !ref) {
      return {
        columnIndexes: [] as number[],
        rows: [] as unknown[][],
        totalCols: 0,
        totalRows: 0,
        truncated: false,
        visibleCols: 0,
        visibleRows: 0,
      };
    }
    const range = XLSX.utils.decode_range(ref);
    const totalRows = Math.max(0, range.e.r - range.s.r + 1);
    const totalCols = Math.max(0, range.e.c - range.s.c + 1);
    const visibleRows = Math.min(totalRows, SHEET_MAX_ROWS);
    const visibleCols = Math.min(totalCols, SHEET_MAX_COLS);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      blankrows: true,
      defval: "",
      header: 1,
      raw: false,
    }) as unknown[][];
    return {
      columnIndexes: Array.from({ length: visibleCols }, (_item, index) => index),
      rows: rows.slice(0, visibleRows),
      totalCols,
      totalRows,
      truncated: totalRows > visibleRows || totalCols > visibleCols,
      visibleCols,
      visibleRows,
    };
  }, [activeSheet, workbook]);

  return (
    <ViewerShell description={document.path} state={state} title={document.name}>
      {state.status === "loading" && <div className="view-only-loading-panel text-sm text-muted-foreground">{state.message}</div>}
      {workbook && (
        <div className="spreadsheet-viewer">
          <div className="sheet-tabs border-b px-3 py-2">
            {workbook.SheetNames.map((sheetName) => (
              <button
                key={sheetName}
                className={cn(
                  "h-8 rounded-md border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground",
                  sheetName === activeSheet && "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                )}
                type="button"
                onClick={() => setActiveSheet(sheetName)}
              >
                {sheetName}
              </button>
            ))}
          </div>
          {sheetModel.truncated && (
            <div className="sheet-status-bar border-b bg-warning px-3 py-2 text-xs text-warning-foreground">
              Showing {sheetModel.visibleRows} rows and {sheetModel.visibleCols} columns of {sheetModel.totalRows} rows and {sheetModel.totalCols} columns.
            </div>
          )}
          {sheetModel.totalRows === 0 || sheetModel.totalCols === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">This sheet is empty.</div>
          ) : (
            <div className="spreadsheet-grid-wrap">
              <table className="spreadsheet-grid">
                <thead>
                  <tr>
                    <th className="spreadsheet-corner" aria-label="row and column headers">
                      <FileText className="mx-auto h-3.5 w-3.5" />
                    </th>
                    {sheetModel.columnIndexes.map((columnIndex) => (
                      <th key={columnIndex}>{XLSX.utils.encode_col(columnIndex)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: sheetModel.visibleRows }, (_item, rowIndex) => {
                    const row = sheetModel.rows[rowIndex] || [];
                    return (
                      <tr key={rowIndex}>
                        <th>{rowIndex + 1}</th>
                        {sheetModel.columnIndexes.map((columnIndex) => (
                          <td key={columnIndex}>
                            <SpreadsheetValue value={row[columnIndex]} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </ViewerShell>
  );
}
