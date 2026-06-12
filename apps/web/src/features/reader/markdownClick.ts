import type { RefObject } from "react";

import { useReader } from "@/features/reader/ReaderProvider";
import { isAbortLikeError } from "@/features/reader/readerErrors";
import type { ReaderLifecycle } from "@/features/reader/useReaderLifecycle";
import { handleMarkdownCopyClick, headingDomId, headingKey } from "@/lib/markdown/shared";
import { bestHeading, type ImageLightboxState, type MarkdownClickHandler } from "@/lib/workbench";

export type UseMarkdownClickBindings = {
  activateReaderPage: () => void;
  openImageLightbox: (image: ImageLightboxState) => void;
  readerLifecycle: Pick<ReaderLifecycle, "openDocument">;
  readerScrollRef: RefObject<HTMLElement | null>;
  setError: (message: string) => void;
};

export function useMarkdownClick(bindings: UseMarkdownClickBindings): MarkdownClickHandler {
  const {
    activateReaderPage,
    openImageLightbox,
    readerLifecycle,
    readerScrollRef,
    setError,
  } = bindings;
  const {
    activeDocument,
    setActiveHeadingKey,
  } = useReader();

  const openMarkdownLink = async (path: string, headingSlug: string, headingTitle: string) => {
    setError("");
    activateReaderPage();
    try {
      const nextDocument = activeDocument?.path === path ? activeDocument : await readerLifecycle.openDocument(path);
      const targetHeading =
        headingSlug || headingTitle
          ? nextDocument.headings.find((heading) => heading.slug === headingSlug) || bestHeading(nextDocument.headings, headingTitle)
          : null;
      if (targetHeading) {
        setActiveHeadingKey(headingKey(targetHeading));
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            readerScrollRef.current
              ?.querySelector<HTMLElement>(`#${headingDomId(targetHeading)}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        });
      }
    } catch (linkError) {
      if (isAbortLikeError(linkError)) return;
      setError(linkError instanceof Error ? linkError.message : "Could not open linked document");
    }
  };

  const handleMarkdownClick: MarkdownClickHandler = (event) => {
    if (handleMarkdownCopyClick(event)) return;

    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;

    const imageElement = target.closest<HTMLElement>("[data-image-src]");
    if (imageElement && event.currentTarget.contains(imageElement)) {
      event.preventDefault();
      openImageLightbox({
        alt: imageElement.dataset.imageAlt || "Image",
        path: imageElement.dataset.imagePath || imageElement.dataset.imageSrc || "Image",
        src: imageElement.dataset.imageSrc || "",
      });
      return;
    }

    const linkElement = target.closest<HTMLElement>("[data-doc-path]");
    if (linkElement && event.currentTarget.contains(linkElement)) {
      event.preventDefault();
      const path = linkElement.dataset.docPath;
      if (path) {
        void openMarkdownLink(path, linkElement.dataset.headingSlug || "", linkElement.dataset.headingTitle || "");
      }
    }
  };

  return handleMarkdownClick;
}
