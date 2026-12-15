import { createHash } from "node:crypto";
import { isIP } from "node:net";

const origin = "https://www.theuxdev.uk";
const destination = "matheusbsalves@gmail.com";
const maxBytes = 8192;
const limits = { name: 150, email: 150, company: 150, service: 150, message: 1500, tel: 0 };
const emailPattern = /^[a-z0-9_+%'-]+(?:\.[a-z0-9_+%'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

function respond(status, headers = {}) {
  return Response.json({ ok: status === 200 }, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

// Limite por instância, complementar ao firewall. Não grava IPs em disco.
const attempts = new Map();
let resetAt = 0;

function allowAttempt(ip) {
  const now = Date.now();
  if (now >= resetAt) {
    attempts.clear();
    resetAt = now + 60000;
  }
  if (!isIP(ip) || attempts.size >= 2048) return false;
  const count = attempts.get(ip) ?? 0;
  if (count >= 5) return false;
  attempts.set(ip, count + 1);
  return true;
}

async function readFields(request) {
  if (!request.body) return null;
  let size = 0;
  const chunks = [];
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new RangeError();
    chunks.push(chunk);
  }
  const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (Object.keys(data).some(key => !Object.hasOwn(limits, key))) return null;

  const fields = {};
  for (const [key, limit] of Object.entries(limits)) {
    const value = Object.hasOwn(data, key) ? data[key] : "";
    if (typeof value !== "string" || value.length > limit) return null;
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(value)) return null;
    if (key !== "message" && /[\r\n\t\u2028\u2029]/u.test(value)) return null;
    fields[key] = value.trim();
  }
  if (!fields.name || !fields.service || !fields.message || !emailPattern.test(fields.email)) return null;
  if (fields.email.indexOf("@") > 64) return null;
  return fields;
}

async function sendMessage({ name, email, company, service, message }, key) {
  const body = JSON.stringify({
    from: "Portfólio <onboarding@resend.dev>",
    to: [destination],
    reply_to: email,
    subject: "Contato pelo portfólio · theuxdev.uk",
    text: [
      "Dados informados pelo visitante",
      "Nome: " + name,
      "E-mail: " + email,
      "Empresa: " + (company || "Não informada"),
      "Projeto: " + service,
      "",
      message,
    ].join("\n"),
  });
  // A mesma mensagem pode ser reenviada após uma falha de rede sem duplicar a entrega.
  const id = createHash("sha256").update(body).digest("hex");
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      "Authorization": "Bearer " + key,
      "Content-Type": "application/json",
      "Idempotency-Key": "contact/" + id,
    },
    body,
  });
  if (!result.ok) return false;
  const { id: messageId } = await result.json();
  return typeof messageId === "string" && messageId.length > 0;
}

export default {
  async fetch(request) {
    const { headers } = request;
    if (request.method !== "POST") return respond(405, { Allow: "POST" });
    if (headers.get("origin") !== origin || new URL(request.url).origin !== origin) return respond(403);
    if (headers.has("sec-fetch-site") && headers.get("sec-fetch-site") !== "same-origin") return respond(403);
    if (headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json"
      || headers.has("content-encoding")) return respond(415);
    if (Number(headers.get("content-length")) > maxBytes) return respond(413);
    if (!allowAttempt(headers.get("x-real-ip") || "")) return respond(429, { "Retry-After": "60" });

    let fields;
    try {
      fields = await readFields(request);
    } catch (error) {
      return respond(error instanceof RangeError ? 413 : 400);
    }
    if (!fields) return respond(400);
    const key = process.env.RESEND_API_KEY;
    if (!key) return respond(503);
    try {
      return respond(await sendMessage(fields, key) ? 200 : 502);
    } catch {
      // Não envia dados do visitante, erros do provedor ou credenciais aos logs ou ao cliente.
      return respond(502);
    }
  },
};
