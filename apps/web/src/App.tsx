import { RouterProvider } from "@tanstack/react-router";

import { router } from "@/routes/router";

export default function App() {
  if (import.meta.env.DEV) {
    console.count("[docs-workbench] App root render");
  }

  return <RouterProvider router={router} />;
}
