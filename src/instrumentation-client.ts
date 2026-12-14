import { reportClientError } from "./lib/reportError";

// Built-in error tracking: crashes on artists' phones are sent to /api/errors.
try {
  window.addEventListener("error", (event) => {
    if (event.error || event.message) reportClientError(event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportClientError(event.reason, "Unhandled promise");
  });
} catch {
  /* never block the app from starting */
}
