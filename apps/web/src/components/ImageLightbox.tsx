import { X, ZoomIn, ZoomOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ImageLightboxState } from "@/lib/workbench";

export function ImageLightbox({
  image,
  onClose,
  onReset,
  onZoomIn,
  onZoomOut,
  zoom,
}: {
  image: ImageLightboxState | null;
  onClose: () => void;
  onReset: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoom: number;
}) {
  if (!image) return null;
  return (
    <div className="image-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Image preview" onClick={onClose}>
      <div className="image-lightbox" onClick={(event) => event.stopPropagation()}>
        <div className="image-lightbox-toolbar">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{image.alt || "Image"}</div>
            <div className="truncate text-xs text-muted-foreground">{image.path}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="secondary" size="icon" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out">
              <ZoomOut className="h-4 w-4" />
            </Button>
            <button className="image-lightbox-zoom" type="button" onClick={onReset} title="Reset zoom">
              {Math.round(zoom * 100)}%
            </button>
            <Button variant="secondary" size="icon" onClick={onZoomIn} aria-label="Zoom in" title="Zoom in">
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close image preview" title="Close">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="image-lightbox-stage">
          <img
            alt={image.alt || "Image"}
            className="image-lightbox-image"
            src={image.src}
            style={{ transform: `scale(${zoom})` }}
          />
        </div>
      </div>
    </div>
  );
}
