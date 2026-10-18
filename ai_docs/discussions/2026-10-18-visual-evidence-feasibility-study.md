# Feasibility Study — Visual Evidence for Ask (cropped table/figure regions + cited AI answers)

Date: 2026-10-18
Status: Feasibility study (no product code changed)
Method: Three independent subagents ran in parallel, then the main agent
synthesised and spot-checked their evidence:
- **A**: hands-on Docling extraction spike on generated digital and scanned PDFs.
- **B**: answer-path spike (Claude API docs plus timing the current Ask CLI path).
- **C**: desk research on OCR/layout tools, benchmarks, and Claude/NotebookLM docs.

Evidence images: `playwright/2026-10-18-visual-evidence-feasibility/`.
Related: `2026-10-18-routes-screens-and-read-fast-path.md`, `DB-PLAN.md`.

## 1. Verdict

**Feasible, and largely buildable on what is already installed.**

The owner's core thesis holds and was demonstrated: **the cropped image is
reliable evidence even when the extracted text is not**. On a deliberately
degraded scan (blurred, JPEG, rotated 0.6°):
- Docling's boxes were pixel-tight;
- the table crop was perfectly readable;
- yet OCR **dropped three rows** (INC-1064/1065/1067) and corrupted 8% of cells.

Showing the crop (not just the text) is therefore the right product call.

Three conditions for success:
1. **Ingest must be a background, resumable job.** CPU cost is ~4 s/page for
   digital PDFs with table structure and ~11 s/page for scanned PDFs (a GPU is
   available: 1.2 / 2.4 s).
2. **The answer path must call the Claude API directly** (streaming,
   citations), not spawn the CLI agent. The current path took 7.0 s to its
   first byte and gave no streaming.
3. **Treat OCR text as a search hint and the crop as ground truth.** The model
   should read the crop image for scanned tables.

```mermaid
flowchart LR
  subgraph Ingest["Ingest (background worker)"]
    P[PDF / scan] --> D["Docling: layout + TableFormer + OCR"]
    D --> R["regions: page, bbox (pt, top-left), label, text"]
    D --> C["crops/*.png (scale 2.0)"]
    R --> DB[("SQLite: regions + FTS5 (unicode61 + trigram)")]
  end
  subgraph Ask["Ask (per question)"]
    Q[question] --> S["search regions < 1 ms typical"]
    S --> E["show evidence cards immediately"]
    S --> M["Claude API: region text blocks + crop images, citations on, streaming"]
    M --> V["validate citations → region ids"]
    V --> UI["answer + 'How I got this' + crop chips → open PDF page with bbox highlight"]
  end
```

## 2. Owner's claims

| # | Claim (owner's idea) | Verdict | Evidence |
|---|---|---|---|
| U1 | An OCR/layout tool can crop tables and figures from scanned and digital PDFs | **CONFIRMED** | Docling found all 4 tables and 3 figures on both the digital and the scanned version. Crops are correct (`scanned-table-crop-ocr-missed-rows.png`, `digital-table-crop.png`) and bboxes align (`*-bbox-overlay.png`). (A) |
| U2 | Crop locations can be stored in a DB as prepared data | **CONFIRMED, and SQLite is enough** | 50k-row prototype: top-10 bm25 in 0.1–1 ms for selective terms, ~77–135 ms worst case on a term present in ~90% of rows (a synthetic skew). DB 187 MB at 50k rows. (A) Postgres is not needed (see the 2026-10-18 RAG answer and `DB-PLAN.md`). |
| U3 | A question can find the region in the DB and show it | **CONFIRMED, with one catch** | OCR text loses spaces ("Regionalrevenue…"), so a plain word index misses it. A **trigram index on whitespace-stripped text** found it in 0.6 ms. (A) |
| U4 | The AI/VLM answers with reasoning; the crop is the evidence | **PARTLY: design confirmed, live quality untested** | Docs confirm per-region citations via custom-content documents, and that crops can be sent as images (not citable). Whether the model catches an OCR/image mismatch is **untested**: there is no API key on this machine. The test harness is ready (B). |

## 3. Claims from the assistant (2026-10-18 answers)

| # | Claim | Verdict | Correction / evidence |
|---|---|---|---|
| M1 | Docling 2.95 exposes crop/bbox/table APIs | **CONFIRMED, with corrections** | All work end-to-end. Corrections: (a) **`generate_table_images` is deprecated**; use `generate_page_images=True` + `TableItem.get_image()`. (b) The default layout model emits only `picture`, never `chart`; the chart type comes from `do_picture_classification` in `meta.classification` (bar 0.9997, line 0.89). (c) The formula line was labelled `text`. (A, C) |
| M2 | `_blocks_from` drops bbox and skips tables/figures | **CONFIRMED** | `docling_parser.py` lines 54–72 skip items without `.text` and never keep `prov.bbox`. (A) |
| M3 | PP-Structure adds a second ML framework; Docling covers the same ground | **PARTLY** | Both do layout, table cells, OCR and crops. PP-StructureV3 genuinely adds chart→table, seal text, and document unwarping/orientation. **A Python 3.13 wheel exists** (paddlepaddle 3.3.1, 195 MB). The real blocker is an OpenCV clash (paddlex pins `opencv-contrib-python==4.10`), so it would need a **separate venv/worker**. Official speed figures are GPU-only, and users report it as slow on CPU. (C) |
| M4 | Evidence lookup < ~200 ms locally | **CONFIRMED** | 0.1–1 ms typical, ≤135 ms worst case at 50k rows. (A) |
| M5 | Custom-content citations map exactly to region IDs | **CONFIRMED (docs), not run live** | Docs: blocks are used as-is; `content_block_location` uses `start_block_index`/`end_block_index` (end exclusive), so a span can cover several regions and must be expanded. `search_result` blocks are an alternative whose `source` field carries the region ID directly. (B, C) |
| M6 | Citations don't attach to images; images go alongside | **CONFIRMED** | Docs: "Only text citations are currently supported. Image citations are not yet possible." Scanned PDFs sent as PDFs are "not citable". Image tokens ≈ ⌈w/28⌉×⌈h/28⌉ (≤ 2576 px long edge on 4.7+ models). (B, C) |
| M7 | Citations can't be combined with structured outputs | **CONFIRMED** | `output_config.format` + citations returns a 400. The "Answer / How I got this" shape must come from the prompt and be validated afterwards. (B, C) |
| M8 | The 5–10 s answer target is achievable with a direct API call | **UNVERIFIED** | No credentials on this machine. For reference, the CLI's own API time was 2.7 s on a tiny prompt. Harness: `feasB/harness.py all` (12 calls). (B) |
| M9 | The current Ask path (CLI subprocess) is the latency driver | **CONFIRMED (measured)** | Invoked exactly as `agents.py` does it: **first byte 7.03 s, total 7.88 s**, no streaming. The CLI re-sends ~24.7k cached tokens of its own system prompt and tools. **New finding:** the owner's personal Claude Code hooks ("PONYTAIL MODE") are injected into every Ask, and the agent has Bash/Edit tools with cwd = the vault. (B) |
| M10 | Charts need AI-generated descriptions to be findable | **PARTLY** | Pictures do carry caption and in-figure text cells (bar values "Q1 42 Q2 55…"). A line chart yields only "Week", so trends and meaning still need a VLM description. SmolVLM and granite-docling are already in the HF cache. (A) |
| M11 | Multi-page tables come back as separate items | **CONFIRMED** | The 70-row table came back as 3 `TableItem`s (pp. 2–4) with the header repeated and nothing linking them. Stitch by header match on consecutive pages. (A) |
| M12 | NotebookLM doesn't do this (differentiator) | **PARTLY / speculative** | NotebookLM has inline citations and, per Google (2024–25), can cite images and read graphs in PDFs. Nothing official shows **cropped regions with bbox highlights**. Coordinate-exact local crops are a plausible differentiator; image citations alone are not. (C) |

## 4. Measured costs (A, Docling 2.95, this machine)

| Pass | CPU (4 threads) | CPU (8 threads) | GPU (RTX 3070 Ti) |
|---|---|---|---|
| Digital, layout only (crops still produced) | **0.9 s/page** | — | — |
| Digital + TableFormer (table structure) | **4.0 s/page** | 3.1 s/page | 1.2 s/page |
| Scanned + RapidOCR + tables | **11.3 s/page** | — | 2.4 s/page |
| Model import + init | ~3.5 s + 1–2 s | | 2.5–10 s init |
| Peak RAM per worker | 2.4 GB digital / 3.7 GB scanned | | |
| Crop size at `images_scale=2.0` | ~94 KB each (digital), ~225 KB each (scanned) | | |

`images_scale` has **no effect on speed**, so use 2.0 for sharper crops. A
300-page scanned book takes ~1 h on CPU and ~12 min on this GPU.

**OCR quality on the scan.** RapidOCR drops inter-word spaces, mis-reads 8% of
table cells, drops rows, and lost the page-4 caption. Tesseract keeps spaces
and is 2× faster, but mangled 323 of 364 cells (it reads grid lines as text).
Keep RapidOCR for tables, and rely on the crop plus a VLM read for anything
that matters.

## 5. Revised design (incorporating the corrections)

### Ingest (background, resumable; reuse the A-5 worker)
- `PdfPipelineOptions(generate_page_images=True, generate_picture_images=True, images_scale=2.0)`.
  Use the GPU when it is available.
- **Two tiers.** A fast pass (layout + crops, no table structure, ~0.9 s/page)
  makes evidence findable quickly. A slow pass adds TableFormer, OCR,
  picture classification, and optional VLM chart descriptions.
- **Keep labels:** table, picture (with `meta.classification`), caption (linked
  to its parent), formula, key_value_region/form.
  - **De-duplicate**: drop a picture whose bbox has IoU ≥ 0.9 with a table, or
    that the classifier calls a table. (A saw the long table emitted as both,
    with the caption on the wrong copy.)
  - **Stitch** multi-page tables.
- **Coordinates:** convert once with
  `to_top_left_origin(doc.pages[n].size.height)` (never assume 792), and store
  in PDF points with `page_w`/`page_h`. Multiply by the render scale only at
  display time.
- **Storage:** crop PNGs as files under the `.airead` extraction cache, with
  paths in SQLite. Index text twice:
  - FTS5 `unicode61`;
  - FTS5 `trigram` over whitespace-stripped text (for OCR output).

  Record `engine`, per-region OCR confidence, and extractor version. Bump the
  extraction cache version so existing PDFs re-extract.

### Ask (per question)
1. Search regions, then show **evidence cards immediately** (crop, file and
   page, label, confidence badge).
2. Make a **direct Claude API call**:
   - streaming, `claude-opus-5-5` with `output_config.effort="low"` set
     explicitly (the default is `medium`);
   - server-side `fallbacks: "default"`;
   - **one custom-content document**, one text block per region, prefixed `[R#]`,
     with `cache_control`;
   - then crop images labelled "R# image:" (tables and charts, especially scanned ones);
   - then the question.
3. Map `content_block_location` ranges back to region IDs. Render citation chips
   from the `citations_delta` stream events. Clicking a chip opens the PDF page
   with the bbox highlighted.
4. Choose one "How I got this" shape:
   - **(a) native citations**: the UI builds the evidence list from the citation
     arrays (recommended, more trustworthy);
   - **(b)** citations off, with a two-section prompt plus the line-based
     validator (works, but needs the format to be steered).
5. Keep the CLI agents for "investigate this" tasks only. The direct path must
   not inherit user hooks or file-system tools.

## 6. Risks, ranked

| # | Risk | Mitigation |
|---|---|---|
| 1 | CPU ingest cost (~11 s/page scanned) and 2.4–3.7 GB RAM per worker | Background resumable queue; GPU when present; two-tier ingest; one worker at a time on laptops |
| 2 | Scanned table text is unreliable (8% bad cells, missing rows, no spaces) | The crop is the evidence; the VLM reads the crop; show a confidence badge; trigram index for search |
| 3 | Image-vs-OCR conflict handling by the model is **unmeasured** | Run `feasB/harness.py` (planted 445 vs 455 mismatch) once an API key is set |
| 4 | 5–10 s answer target **unmeasured** for the direct API | Same harness: TTFT/total for 3 runs plus a cache pair |
| 5 | Duplicate picture/table regions with mis-attached captions | IoU de-dup + classifier rule at ingest |
| 6 | Multi-page tables split | Header-match stitching across consecutive pages |
| 7 | No neutral benchmark of current Docling (Heron) vs PP-StructureV3 | Build a 20–50-PDF gold set from the owner's real documents. Switch (separate venv) only if Docling misses tables or cells measurably more often, or if seals/charts/Chinese matter. Try Granite-Docling first |
| 8 | Licence drift in alternatives (PyMuPDF AGPL; Marker/Surya weights revenue-capped; MinerU custom) | Stay on Docling (MIT, models Apache/CDLA); review licences before adding any alternative |
| 9 | The current Ask path leaks user hooks and gives the agent write tools in the vault | Direct API path for grounded Q&A; sandbox the CLI path (`--bare`-style flags or a clean config) |
| 10 | No real-table test fixtures in the repo | Add A's generated `report.html` → digital and scanned PDFs as fixtures |

## 7. Phased plan

| Phase | Scope | Exit criterion |
|---|---|---|
| **0. Unblock** | Set an API key; run `feasB/harness.py all` (12 calls) | TTFT/total measured; mismatch-catch result recorded |
| **1. Regions in BE** | Extend `_blocks_from` → `regions` table + crops + FTS (unicode61 + trigram); de-dup; coordinates in points; fixtures | Pytest on digital and scanned fixtures; bbox overlay test |
| **2. Evidence on Ask** | `/api/evidence?q=` + evidence cards + "open PDF page with highlight" | Evidence in < 300 ms end-to-end on the fixtures |
| **3. Cited answers** | Direct API, custom-content citations → region IDs, crop images, streaming chips | Every chip resolves to a region; validator passes |
| **4. Quality** | Two-tier ingest, GPU, VLM chart descriptions, multi-page stitching, gold set; PP-StructureV3 only if the gold set says so | Gold-set table recall/precision reported |

## Sources

- Subagent A artefacts: `/tmp/claude-1000/-home-ejanton-personal-projects-docs-workbench/feasA/`
  (key images copied to `playwright/2026-10-18-visual-evidence-feasibility/`).
- Subagent B artefacts: `/tmp/claude-1000/-home-ejanton-personal-projects-docs-workbench/feasB/`
  (`harness.py`, `b5_cli.py`, `table_crop.png`).
- Claude docs: platform.claude.com/docs/en/build-with-claude/{citations,vision,pdf-support}.
- Docling: docling-project.github.io/docling/concepts/OCR/; arxiv.org/html/2408.09869v5.
- PP-StructureV3: paddleocr.ai/latest/en/version3.x/pipeline_usage/PP-StructureV3.html;
  pypi.org/pypi/paddlepaddle/3.3.1/json; arxiv.org/html/2507.05595 (vendor report).
- OmniDocBench: github.com/opendatalab/OmniDocBench (v1.6, 2026-04-10; Docling not listed).
- NotebookLM: support.google.com/notebooklm/answer/16164461; blog.google (2024 global launch);
  workspaceupdates.googleblog.com (2025-04, images in PDFs).
  Marked speculative where official evidence is thin.

## Telemetry

| Agent | Role | Tokens | Tool uses | Duration |
|---|---|---|---|---|
| A | Docling extraction spike | 96,634 | 32 | 991 s |
| B | Answer path + latency | 145,709 | 27 | 263 s (0 API calls, 2 CLI runs) |
| C | Desk research | 113,709 | 50 | 387 s |

- Main agent: Claude Opus 5.5 (1M context).
- Session cumulative to this point (main transcript, summed `message.usage`):
  149 API calls, 187 tool uses; input 306 · output 127,678 · cache-write
  976,455 · cache-read 27,697,900 tokens; 2026-10-17 10:05 → 2026-10-18 08:25 UTC.
- The dollar cost depends on the plan; the CLI `/cost` figure is authoritative.

Side effect noted by A: enabling `do_picture_classification` downloaded the
33 MB `DocumentFigureClassifier-v2.5` model into `~/.cache/huggingface/hub`.
