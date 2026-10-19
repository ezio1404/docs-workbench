import { useLocation } from "@tanstack/react-router";

// URL-ownership hooks rewrite their route's search params from state. During a
// cross-route navigation the leaving route stays mounted (lazy chunk load), so a
// state change mid-leave (e.g. Ask citation opening a doc, then navigating to
// /reader) would let the stale route rewrite the URL back to itself and cancel
// the navigation. Only allow the rewrite while this route owns the committed URL.
export function useRouteUrlWriteGuard(route: string): boolean {
  return useLocation({ select: (location) => location.pathname === route });
}
