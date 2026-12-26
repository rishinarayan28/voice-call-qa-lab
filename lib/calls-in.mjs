// Calls that come from outside: pasted transcripts, recordings, and voice platforms.
import { clean } from "./store.mjs";
import { fromBolna, fromVapi } from "./health.mjs";
import { toRoman } from "./hindi.mjs";
const AGENT = /^(agent|assistant|ai|bot|meera|ai agent|voice agent)$/i, CALLER = /^(customer|caller|user|human|client|buyer)$/i;
export function parseTranscript(text) {
  const out = []; for (const raw of String(text || "").slice(0, 60000).split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue; const m = /^(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?([A-Za-z ]{2,14})\s*[:\-–]\s*(.*)$/.exec(line), who = m && (AGENT.test(m[1].trim()) ? "agent" : CALLER.test(m[1].trim()) ? "customer" : null);
    if (who) out.push({ who, text: m[2] }); else if (out.length) out.at(-1).text += " " + line;
  }
  return out.map(t => ({ who: t.who, text: clean(toRoman(t.text), 600).replace(/\s+/g, " ") })).filter(t => t.text).slice(0, 120);
}
// Two channels: we know who spoke. One channel: a guess from pauses and questions, which the reviewer corrects.
export function draftLines(channels) {
  if (channels.length > 1) return channels.flatMap((l, c) => l.map(p => ({ who: c ? "customer" : "agent", text: toRoman(p.text), a: p.a, b: p.b }))).sort((x, y) => x.a - y.a);
  let who = "agent", last = null; return channels[0].map(p => { if (last && (p.a - last.b > 0.5 || /\?\s*$/.test(last.text))) who = who === "agent" ? "customer" : "agent"; last = p; return { who, text: toRoman(p.text), a: p.a, b: p.b }; });
}
export async function limited(r, max = 2e7) { // a platform's answer can't fill the memory
  const parts = []; let n = 0; if (r.body) for await (const p of r.body) { n += p.length; if (n > max) throw Object.assign(new Error("The platform sent too much at once. Import fewer calls."), { code: 502 }); parts.push(p); }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { throw Object.assign(new Error("The platform's answer couldn't be read."), { code: 502 }); }
}
const env = k => process.env[k] || "", get = async (url, key) => { let r; try { r = await fetch(url, { headers: { Authorization: "Bearer " + key }, signal: AbortSignal.timeout(15000), redirect: "error" }); } catch { throw Object.assign(new Error("Couldn't reach the voice platform."), { code: 502 }); } if (!r.ok) throw Object.assign(new Error(r.status === 401 || r.status === 403 ? "The platform refused the key. Check it in the .env file." : `The platform answered with an error (${r.status}).`), { code: 502 }); return limited(r); };
const BOLNA = () => env("BOLNA_URL") || "https://api.bolna.ai", VAPI = () => env("VAPI_URL") || "https://api.vapi.ai", id = s => { if (!/^[\w-]{6,64}$/.test(s || "")) throw Object.assign(new Error("That ID doesn't look right."), { code: 400 }); return s; };
// Read-only. Written from the public API documentation of each platform.
export const platforms = {
  bolna: { name: "Bolna", key: () => env("BOLNA_API_KEY"), needsAgent: true,
    list: async agent => { const to = new Date(), from = new Date(to - 6.9 * 864e5), r = await get(`${BOLNA()}/v2/agent/${id(agent)}/executions?from=${from.toISOString()}&to=${to.toISOString()}&page_size=30`, env("BOLNA_API_KEY")); return (r.data || []).filter(x => x.status === "completed").map(x => ({ id: x.id, at: x.created_at, seconds: Math.round(x.conversation_duration || 0) })); },
    one: async x => { const r = await get(`${BOLNA()}/executions/${id(x)}`, env("BOLNA_API_KEY")); return { transcript: r.transcript, transferred: r.termination_reason === "call_transferred" || !!r.transfer_call_data?.status, at: r.created_at, health: fromBolna(r) }; } },
  vapi: { name: "Vapi", key: () => env("VAPI_API_KEY"), needsAgent: false,
    list: async () => (await get(`${VAPI()}/call?limit=30`, env("VAPI_API_KEY"))).filter(x => x.status === "ended").map(x => ({ id: x.id, at: x.createdAt, seconds: x.startedAt && x.endedAt ? Math.round((new Date(x.endedAt) - new Date(x.startedAt)) / 1000) : 0 })),
    one: async x => { const r = await get(`${VAPI()}/call/${id(x)}`, env("VAPI_API_KEY")); return { transcript: r.artifact?.transcript || r.transcript, transferred: r.endedReason === "assistant-forwarded-call", at: r.createdAt, health: fromVapi(r) }; } },
};
