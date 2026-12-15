import test from "node:test";
import assert from "node:assert/strict";
import contact from "../api/contact.mjs";

const origin = "https://www.theuxdev.uk";
const valid = { name: "Ana", email: "ana@example.com", service: "Site", message: "Olá!\nTeste." };

function submit(ip, data = valid, headers = {}) {
  return contact.fetch(new Request(origin + "/api/contact/", {
    method: "POST",
    headers: { origin, "x-real-ip": ip, "content-type": "application/json", ...headers },
    body: JSON.stringify(data),
  }));
}

test("contact endpoint", async (t) => {
  const previousKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
  });
  const send = t.mock.method(globalThis, "fetch", async () => Response.json({ id: "test" }));
  const ip = "192.0.2.1";
  assert.equal((await submit(ip)).status, 503);
  process.env.RESEND_API_KEY = "test-only";
  assert.equal((await submit(ip, valid, { origin: "https://example.org" })).status, 403);
  assert.equal((await submit(ip, valid, { "content-type": "text/plain" })).status, 415);
  assert.equal((await submit(ip, { ...valid, message: "x".repeat(8193) })).status, 413);
  for (const [index, change] of [
    { to: "another@example.com" }, { email: "a@example.com\r\nCc: x@example.org" },
    { tel: "spam" }, { name: ["Ana"] }, { message: "  " }, { message: "x".repeat(1501) },
  ].entries()) {
    assert.equal((await submit("192.0.2." + (10 + index), { ...valid, ...change })).status, 400);
  }
  assert.equal(send.mock.callCount(), 0);

  const response = await submit(ip);
  assert.deepEqual(await response.json(), { ok: true });
  const [url, options] = send.mock.calls[0].arguments;
  const body = JSON.parse(options.body);
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(body.from, "Portfólio <contato@portfolio.theuxdev.uk>");
  assert.deepEqual(body.to, ["info@theuxdev.uk"]);
  assert.equal(body.reply_to, valid.email);
  assert.equal(body.html, undefined);
  assert.ok(body.text.includes(valid.message));

  send.mock.mockImplementation(async () => Response.json({ error: "private" }, { status: 403 }));
  const failure = await submit(ip);
  assert.equal(failure.status, 502);
  assert.deepEqual(await failure.json(), { ok: false });
  assert.equal((await submit(ip)).status, 502);
  assert.equal((await submit(ip)).status, 429);
  assert.equal(send.mock.callCount(), 3);
});
