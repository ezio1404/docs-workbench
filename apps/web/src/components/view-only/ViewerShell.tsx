import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ViewerState } from "@/components/view-only/types";

function canUseFullscreen() {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.fullscreenEnabled &&
      typeof document.documentElement.requestFullscreen === "function" &&
      typeof document.exitFullscreen === "function",
  );
}

function useFullscreen() {
  const shellRef = useRef<HTMLElement | null>(null);
  const [fullscreenElement, setFullscreenElement] = useState<Element | null>(() =>
    typeof document === "undefined" ? null : document.fullscreenElement,
  );
  const [fullscreenSupported, setFullscreenSupported] = useState(canUseFullscreen);
  const [fullscreenError, setFullscreenError] = useState("");

  useEffect(() => {
    const syncFullscreenState = () => {
      setFullscreenElement(document.fullscreenElement);
      setFullscreenSupported(canUseFullscreen());
      if (!document.fullscreenElement) setFullscreenError("");
    };

    syncFullscreenState();
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("fullscreenerror", syncFullscreenState);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener("fullscreenerror", syncFullscreenState);
    };
  }, []);

  const isFullscreen = fullscreenElement === shellRef.current;

  const toggleFullscreen = async () => {
    const shell = shellRef.current;
    if (!shell || !fullscreenSupported) return;

    setFullscreenError("");
    try {
      if (isFullscreen) {
        await document.exitFullscreen();
      } else {
        await shell.requestFullscreen({ navigationUI: "hide" });
      }
    } catch (error) {
      setFullscreenError(error instanceof Error ? error.message : "Fullscreen is not available for this viewer.");
    }
  };

  return {
    fullscreenError,
    fullscreenSupported,
    isFullscreen,
    shellRef,
    toggleFullscreen,
  };
}

export function ViewerShell({
  children,
  description,
  state,
  title,
}: {
  children: ReactNode;
  description?: string;
  state?: ViewerState;
  title: string;
}) {
  const { fullscreenError, fullscreenSupported, isFullscreen, shellRef, toggleFullscreen } = useFullscreen();
  const fullscreenLabel = isFullscreen ? "Exit fullscreen" : "Enter fullscreen";

  return (
    <section
      ref={shellRef}
      className={cn("view-only-shell rounded-lg border bg-background", isFullscreen && "view-only-shell-fullscreen")}
    >
      <div className="view-only-heading border-b px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
          {description && <div className="truncate text-xs text-muted-foreground">{description}</div>}
        </div>
        <div className="view-only-heading-actions">
          <div className="rounded-md border bg-muted/45 px-2 py-1 text-xs font-semibold text-muted-foreground">View only</div>
          <Button
            size="icon"
            variant="secondary"
            disabled={!fullscreenSupported}
            title={fullscreenSupported ? fullscreenLabel : "Fullscreen is not available in this browser"}
            aria-label={fullscreenLabel}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>
      {fullscreenError && (
        <div className="border-b bg-warning px-4 py-2 text-xs text-warning-foreground">{fullscreenError}</div>
      )}
      {state?.status === "error" ? (
        <div className="m-4 rounded-md border bg-warning p-3 text-sm text-warning-foreground">{state.message}</div>
      ) : (
        <div className="view-only-content">{children}</div>
      )}
    </section>
  );
}
