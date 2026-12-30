import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router";

import { RootLayout } from "@/app/AppProviders";
import { getActiveVaultId } from "@/features/persistence/workspaceStorage";
import { queryClient } from "@/lib/queryClient";
import { readerRouteLoader, readerRouteLoaderDeps } from "@/routes/readerRouteLoader";
import {
  pathFromRouteSearch,
  parseCompactRouteSearch,
  stringifyCompactRouteSearch,
  validateCompactRouteSearch,
} from "@/routes/searchValidators";

// Router-level context exposed to route loaders. Phase 6.3 follow-on seam:
// loaders can read the QueryClient singleton and resolve the active vault-id
// without crossing the React provider boundary or duplicating reader-cache
// ownership.
export type RouterContext = {
  getActiveVaultId: () => string | null;
  queryClient: QueryClient;
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  validateSearch: validateCompactRouteSearch,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: validateCompactRouteSearch,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: pathFromRouteSearch(search),
      search,
      replace: true,
    });
  },
});

const readerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "reader",
  validateSearch: validateCompactRouteSearch,
  loaderDeps: readerRouteLoaderDeps,
  loader: readerRouteLoader,
  component: lazyRouteComponent(() => import("@/routes/ReaderRoute"), "ReaderRoute"),
});

const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "search",
  validateSearch: validateCompactRouteSearch,
  component: lazyRouteComponent(() => import("@/routes/SearchRoute"), "SearchRoute"),
});

const compareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "compare",
  validateSearch: validateCompactRouteSearch,
  component: lazyRouteComponent(() => import("@/routes/CompareRoute"), "CompareRoute"),
});

const askRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "ask",
  validateSearch: validateCompactRouteSearch,
  component: lazyRouteComponent(() => import("@/routes/AskRoute"), "AskRoute"),
});

// Standalone operational routes (FE Phase 7): full-page utility views. RootLayout
// branches by pathname so these render bare (no workspace chrome / providers)
// while the content routes render inside the AppShell workspace shell.
const indexingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "indexing",
  validateSearch: validateCompactRouteSearch,
  component: lazyRouteComponent(() => import("@/routes/IndexingRoute"), "IndexingRoute"),
});

// Access from phones and tablets on the same network. Managed on this PC only.
const devicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "devices",
  validateSearch: validateCompactRouteSearch,
  component: lazyRouteComponent(() => import("@/routes/DevicesRoute"), "DevicesRoute"),
});

// Board is a workspace page, but AppShellWorkspaceMain mounts it outside the
// Outlet so it stays alive across tab switches; the route renders nothing. The
// loader only warms the chunk on hover/intent preload.
const boardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "board",
  validateSearch: validateCompactRouteSearch,
  loader: () => import("@/routes/BoardRoute").then(() => undefined),
  component: () => null,
});

const documentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "documents/$documentId",
  validateSearch: validateCompactRouteSearch,
  component: lazyRouteComponent(() => import("@/routes/DocumentRoute"), "DocumentRoute"),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  readerRoute,
  searchRoute,
  compareRoute,
  askRoute,
  indexingRoute,
  devicesRoute,
  boardRoute,
  documentRoute,
]);

export const router = createRouter({
  routeTree,
  context: {
    getActiveVaultId,
    queryClient,
  },
  defaultPreload: "intent",
  parseSearch: parseCompactRouteSearch,
  stringifySearch: stringifyCompactRouteSearch,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
