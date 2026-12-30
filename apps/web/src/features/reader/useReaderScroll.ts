import {
  useEffect,
  useLayoutEffect,
  useRef,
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
  // Last scroll offset this hook saw or set, and on which element. Lets a
  // document switch tell "already there" without reading layout.
  const lastKnownScrollRef = useRef<{ element: HTMLElement | null; top: number }>({ element: null, top: 0 });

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
    const scrollTop = readerScrollRef.current.scrollTop;
    lastKnownScrollRef.current = { element: readerScrollRef.current, top: scrollTop };
    const nextScroll = recordReaderScroll(activeDocument.path, scrollTop);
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
    // scrollTo forces a synchronous layout of the document that was just
    // committed. Skip it when the container is already at the target, which is
    // every switch in Editor/Split (CM6 scrolls internally) and every switch
    // between documents read from the top.
    const container = readerScrollRef.current;
    const lastKnown = lastKnownScrollRef.current;
    if (container && (lastKnown.element !== container || lastKnown.top !== storedTop)) {
      container.scrollTo({ top: storedTop });
      lastKnownScrollRef.current = { element: container, top: storedTop };
    }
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

  // Keep the active tab in view. Deferred to the next animation frame so it
  // shares that frame's layout; run directly in the effect it forced a second,
  // synchronous layout of the document that was just committed.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const activeTab = readerTabsRef.current?.querySelector<HTMLElement>("[data-reader-tab-active='true']");
      activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeDocument?.path, openDocumentTabs.length]);

  return { handleReaderScroll };
}
