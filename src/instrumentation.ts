import type { Instrumentation } from "next";

/** Every uncaught server error (pages, API routes) goes to the built-in error log. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError, toError } = await import("./lib/errorLog");
  const e = toError(err);
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
  const ua = request.headers["user-agent"];
  await logError({
    source: "server",
    message: e.message + (digest ? ` (digest ${digest})` : ""),
    stack: e.stack,
    path: `${request.path} [${request.method}] ${context.routeType}`,
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  });
};
