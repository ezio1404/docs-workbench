import { useEffect, useState } from "react";

import type { ImageLightboxState } from "@/lib/workbench";

export type ImageLightboxControls = {
  closeImageLightbox: () => void;
  imageLightbox: ImageLightboxState | null;
  imageZoom: number;
  openImageLightbox: (image: ImageLightboxState) => void;
  resetImageZoom: () => void;
  zoomImageIn: () => void;
  zoomImageOut: () => void;
};

export function useImageLightbox(): ImageLightboxControls {
  const [imageLightbox, setImageLightbox] = useState<ImageLightboxState | null>(null);
  const [imageZoom, setImageZoom] = useState(1);

  const closeImageLightbox = () => setImageLightbox(null);
  const resetImageZoom = () => setImageZoom(1);
  const zoomImageIn = () => setImageZoom((value) => Math.min(4, value + 0.25));
  const zoomImageOut = () => setImageZoom((value) => Math.max(0.5, value - 0.25));
  const openImageLightbox = (image: ImageLightboxState) => {
    resetImageZoom();
    setImageLightbox(image);
  };

  useEffect(() => {
    if (!imageLightbox) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeImageLightbox();
      }
      if (event.key === "+" || event.key === "=") {
        zoomImageIn();
      }
      if (event.key === "-") {
        zoomImageOut();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [imageLightbox]);

  return {
    closeImageLightbox,
    imageLightbox,
    imageZoom,
    openImageLightbox,
    resetImageZoom,
    zoomImageIn,
    zoomImageOut,
  };
}
