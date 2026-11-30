import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { router } from "./router";
import "./index.css";

// After a deploy, a tab opened earlier asks for page files that no longer exist. Reload once to get the new
// version instead of showing an error page; the timestamp stops a reload loop if the server itself is broken.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("deep-notes:reloaded-for-update") ?? 0);
  if (Date.now() - last < 30_000) return;
  event.preventDefault();
  sessionStorage.setItem("deep-notes:reloaded-for-update", String(Date.now()));
  window.location.reload();
});

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
