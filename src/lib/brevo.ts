/** Escape user-supplied text before putting it into email HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface SendEmailParams {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
}

export async function sendBrevoEmail({
  toEmail,
  toName,
  subject,
  htmlContent,
}: SendEmailParams): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      // Not silent on the live site: password-reset emails would never arrive.
      console.error(`[email] BREVO_API_KEY is not set — email NOT sent (subject: ${subject})`);
      return { ok: false, error: "Email is not configured" };
    }
    console.log(`[Brevo Dev Mock] To: ${toEmail} | Subject: ${subject}`);
    return { ok: true };
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      // Never let a slow email service hang the request (e.g. "Forgot password").
      signal: AbortSignal.timeout(8000),
      headers: {
        "accept": "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: process.env.BREVO_SENDER_NAME || "Shringar Book",
          email: process.env.BREVO_SENDER_EMAIL || "noreply@shringarbook.com",
        },
        to: [{ email: toEmail, name: toName || toEmail }],
        subject,
        htmlContent,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`[email] Brevo refused "${subject}" (${res.status}): ${text.slice(0, 300)}`);
      return { ok: false, error: text };
    }
    return { ok: true };
  } catch (err) {
    console.error(`[email] Could not send "${subject}":`, err);
    return { ok: false, error: String(err) };
  }
}
