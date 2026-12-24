import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { resetEmailConfigured, sendTransactionalEmail } from "./mail.ts";

const realFetch = globalThis.fetch;
const realError = console.error;
const mail = { to: "player@example.test", subject: "Reset", html: "<p>Hi</p>" };
let calls: string[] = [];

/** shared: what the shared service answers, [status, body], or "down". The app's own sender always works. */
function answer(shared: "down" | [number, unknown]) {
  globalThis.fetch = async (url, init) => {
    const own = String(url).includes("api.resend.com");
    calls.push(own ? "own" : "shared");
    if (own) return Response.json({ id: "x" });
    assert.equal(JSON.parse(String(init?.body)).kind, "service");
    if (shared === "down") throw new Error("timeout");
    return Response.json(shared[1], { status: shared[0] });
  };
}

beforeEach(() => {
  calls = [];
  console.error = () => {};
  process.env.SHARED_EMAIL_KEY = "mail_test";
  process.env.RESEND_API_KEY = "re_test";
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  delete process.env.SHARED_EMAIL_KEY;
  delete process.env.RESEND_API_KEY;
});

test("the shared service sends it, once", async () => {
  answer([200, { send: { status: "sent" } }]);
  assert.deepEqual(await sendTransactionalEmail(mail), { sent: true, error: null });
  assert.deepEqual(calls, ["shared"]);
});

test("our own sender steps in only when nothing went out", async () => {
  for (const said of [[400, {}], [401, {}], [429, {}], [503, {}], [200, { send: { status: "failed" } }]] as [number, unknown][]) {
    calls = [];
    answer(said);
    assert.equal((await sendTransactionalEmail(mail)).sent, true, String(said[0]));
    assert.deepEqual(calls, ["shared", "own"], String(said[0]));
  }
});

test("an email that may have gone out is never sent twice, and never called sent", async () => {
  for (const said of ["down", [500, {}], [200, { send: { status: "unknown" } }]] as ("down" | [number, unknown])[]) {
    calls = [];
    answer(said);
    const result = await sendTransactionalEmail(mail);
    assert.equal(result.sent, false);
    assert.equal(result.maybeSent, true);
    assert.deepEqual(calls, ["shared"]);
  }
});

test("without a shared key it works as before, and either key counts as set up", async () => {
  delete process.env.SHARED_EMAIL_KEY;
  answer("down");
  assert.equal((await sendTransactionalEmail(mail)).sent, true);
  assert.deepEqual(calls, ["own"]);
  delete process.env.RESEND_API_KEY;
  assert.equal(resetEmailConfigured(), false);
  assert.equal((await sendTransactionalEmail(mail)).sent, false);
  process.env.SHARED_EMAIL_KEY = "mail_test";
  assert.equal(resetEmailConfigured(), true);
});
