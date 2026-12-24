/**
 * Transactional email for THIS app (password reset, lesson notices).
 * The shared email service sends it. This app's own Resend sender is the backup, used only when the
 * service says nothing went out (or SHARED_EMAIL_KEY is not set).
 * Fail loud: callers get { sent: false, error } — never claim an email went out.
 * `maybeSent` is true when nobody can say: it may have arrived, so do not send it again.
 */
import { sendShared } from "./shared-mail.ts";

const FROM =
  process.env.RESEND_FROM?.trim() ||
  "United Under God <no-reply@emails.unitedundergod.org>";
const REPLY_TO =
  process.env.RESEND_REPLY_TO?.trim() || "lincoln@unitedundergod.org";

export function resetEmailConfigured(): boolean {
  return Boolean(process.env.SHARED_EMAIL_KEY?.trim() || process.env.RESEND_API_KEY?.trim());
}

export async function sendTransactionalEmail(opts: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; error: string | null; maybeSent?: boolean }> {
  const shared = process.env.SHARED_EMAIL_KEY?.trim();
  if (shared) {
    const result = await sendShared(opts, shared);
    if (result === "sent") return { sent: true, error: null };
    if (result === "unsure") {
      return { sent: false, maybeSent: true, error: "The shared email service did not confirm it" };
    }
  }
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    return {
      sent: false,
      error: shared
        ? "The shared email service sent nothing, and there is no backup RESEND_API_KEY"
        : "SHARED_EMAIL_KEY and RESEND_API_KEY are not set on this deployment.",
    };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM,
        to: opts.to,
        subject: opts.subject,
        html: opts.html,
        reply_to: REPLY_TO,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        sent: false,
        error: `Resend ${res.status}: ${body.slice(0, 240)}`,
      };
    }
    return { sent: true, error: null };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Email send failed",
    };
  }
}
