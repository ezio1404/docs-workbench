import {
  useEffect,
  useLayoutEffect,
  type MutableRefObject,
  type RefObject,
} from "react";

import { useReader } from "@/features/reader/ReaderProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { headingKey } from "@/lib/markdown/shared";

export type UseReaderScrollBindings = {
  readerScrollRef: RefObject<HTMLElement | null>;
  readerTabsRef: RefObject<HTMLDivElement | null>;
  scrollFrame: MutableRefObject<number | null>;
  pendingHeadingScrollRef: MutableRefObject<{ key: string; releaseAt: number; targetTop: number } | null>;
  recordReaderScroll: (path: string, top: number) => Record<string, number>;
  scheduleWorkspaceSave: (snapshot: Record<string, number>) => void;
};

export type ReaderScroll = {
  handleReaderScroll: () => void;
};

export function useReaderScroll(bindings: UseReaderScrollBindings): ReaderScroll {
  const {
    readerScrollRef,
    readerTabsRef,
    scrollFrame,
    pendingHeadingScrollRef,
    recordReaderScroll,
    scheduleWorkspaceSave,
  } = bindings;
  const {
    activeDocument,
    openDocumentTabs,
    readerScrollByPathRef,
    setActiveHeadingKey,
  } = useReader();
  const { activePage } = useWorkspace();

  const updateActiveHeadingFromScroll = () => {
    if (!activeDocument || activePage !== "reader") return;
    const container = readerScrollRef.current;
    if (!container || activeDocument.headings.length === 0) {
      setActiveHeadingKey(null);
      return;
    }
    const headingElements = Array.from(container.querySelectorAll<HTMLElement>("[data-heading-key]"));
    // Headings exist but none are rendered here (Editor mode shows CodeMirror,
    // whose own spy in EditableDocumentBody owns the key): leave it alone.
    // Clearing it raced that spy and could leave the outline/URL heading empty.
    if (!headingElements.length) return;
    const pendingHeadingScroll = pendingHeadingScrollRef.current;
    if (pendingHeadingScroll) {
      const targetStillExists = headingElements.some((element) => element.dataset.headingKey === pendingHeadingScroll.key);
      const targetReached = Math.abs(container.scrollTop - pendingHeadingScroll.targetTop) <= 8;
      const expired = window.performance.now() > pendingHeadingScroll.releaseAt;
      if (targetStillExists && !targetReached && !expired) {
        setActiveHeadingKey((previous) => (previous === pendingHeadingScroll.key ? previous : pendingHeadingScroll.key));
        return;
      }
      pendingHeadingScrollRef.current = null;
    }
    const containerTop = container.getBoundingClientRect().top;
    let currentKey = headingElements[0].dataset.headingKey || null;
    for (const element of headingElements) {
      const top = element.getBoundingClientRect().top - containerTop;
      if (top <= 96) {
        currentKey = element.dataset.headingKey || currentKey;
      } else {
        break;
      }
    }
    setActiveHeadingKey((previous) => (previous === currentKey ? previous : currentKey));
  };

  const scheduleActiveHeadingUpdate = () => {
    if (scrollFrame.current !== null) return;
    scrollFrame.current = window.requestAnimationFrame(() => {
      scrollFrame.current = null;
      updateActiveHeadingFromScroll();
    });
  };

  const handleReaderScroll = () => {
    if (activePage !== "reader") return;
    scheduleActiveHeadingUpdate();
    if (!activeDocument?.path || !readerScrollRef.current) return;
    const nextScroll = recordReaderScroll(activeDocument.path, readerScrollRef.current.scrollTop);
    scheduleWorkspaceSave(nextScroll);
  };

  useLayoutEffect(() => {
    if (scrollFrame.current !== null) {
      window.cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    }
    if (!activeDocument || activePage !== "reader") {
      pendingHeadingScrollRef.current = null;
      setActiveHeadingKey(null);
      return;
    }
    const storedTop = readerScrollByPathRef.current[activeDocument.path] || 0;
    readerScrollRef.current?.scrollTo({ top: storedTop });
    pendingHeadingScrollRef.current = null;
    setActiveHeadingKey(activeDocument.headings[0] ? headingKey(activeDocument.headings[0]) : null);
    scrollFrame.current = window.requestAnimationFrame(() => {
      scrollFrame.current = null;
      updateActiveHeadingFromScroll();
    });
    return () => {
      if (scrollFrame.current !== null) {
        window.cancelAnimationFrame(scrollFrame.current);
        scrollFrame.current = null;
      }
    };
  }, [activeDocument?.path, activePage]);

  useEffect(() => {
    const activeTab = readerTabsRef.current?.querySelector<HTMLElement>("[data-reader-tab-active='true']");
    activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeDocument?.path, openDocumentTabs.length]);

  return { handleReaderScroll };
}
