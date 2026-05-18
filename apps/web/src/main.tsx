import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import { installReaderPerfCollector } from "./features/reader-cache/readerPerfCollector";
import "./index.css";

installReaderPerfCollector();

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
