/**
 * Honeypot: a form field people never see or fill in. Simple bots fill every field,
 * so a value here means the request came from a bot. The server then answers as if
 * it worked (so the bot learns nothing) and saves nothing. Rate limits still apply
 * on top of this for bots that skip the field.
 *
 * The name is deliberately meaningless so browsers' autofill never fills it.
 */
export const HONEYPOT_FIELD = "hp_ref_code";

/** True when the hidden field came back filled in. */
export function isBotSubmission(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const v = (body as Record<string, unknown>)[HONEYPOT_FIELD];
  return typeof v === "string" && v.trim().length > 0;
}

/** Reads the hidden field from a submitted <form>. */
export function honeypotValue(form: HTMLFormElement): string {
  const el = form.elements.namedItem(HONEYPOT_FIELD);
  return el instanceof HTMLInputElement ? el.value : "";
}
