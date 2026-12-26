import { echo } from "./lib/hearing.mjs"; import http from "node:http";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import * as db from "./lib/store.mjs";
import { render, voiceFor, clip, cut, raw, wav, hear, warmEar, engine, stopVoice } from "./lib/voice.mjs";
import { byId, scenarios } from "./lib/scenarios.mjs";
import { tag, PURPOSES, RESULTS, REASONS } from "./lib/tagger.mjs";
import { parseTranscript, draftLines, platforms } from "./lib/calls-in.mjs";
import { measure, tone, want, MANNER } from "./lib/tone.mjs";
import * as fix from "./lib/fixes.mjs";
import * as cr from "./lib/promises.mjs"; import { health, csv } from "./lib/health.mjs"; import { QUICK, trial } from "./lib/trials.mjs"; import * as people from "./lib/people.mjs"; import { KINDS, LEVELS, CALLS, noisy, noisyCall } from "./lib/noise.mjs";
import { toRoman } from "./lib/hindi.mjs";
import { checkTurns, words } from "./lib/checks.mjs";
import { ACTIONS, MODEL, agentReply, warmModel, guarded, loadScript, modelReady } from "./lib/agent.mjs";
try { process.loadEnvFile(process.env.QA_HOME ? process.env.QA_HOME.replace(/\/?$/, "/.env") : new URL(".env", import.meta.url)); } catch {} // optional: platform keys
const PORT = +(process.env.PORT || 4173), HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const FILES = { "/": ["index.html", "text/html"], "/app.js": ["app.js", "text/javascript"], "/style.css": ["style.css", "text/css"], "/mic.js": ["mic.js", "text/javascript"], "/more.js": ["more.js", "text/javascript"], "/start.js": ["start.js", "text/javascript"], "/fix.js": ["fix.js", "text/javascript"], "/health.js": ["health.js", "text/javascript"], "/rules.js": ["rules.js", "text/javascript"], "/lab.js": ["lab.js", "text/javascript"], "/dm-sans.woff2": ["dm-sans.woff2", "font/woff2"] };
const HEAD = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin", "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; media-src blob:; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
class Bad extends Error { constructor(code, m) { super(m); this.code = code; } }
const SCRIPTS = ["v1", "v2", "v3", "v4", "draft"], script = async v => v === "draft" ? (await db.draft()) || await loadScript("v2") : loadScript(v);
async function body(q) {
  if (!/^application\/json\b/.test(q.headers["content-type"] || "")) throw new Bad(415, "Send JSON.");
  if (+q.headers["content-length"] > 100_000) throw new Bad(413, "That is too large.");
  let n = 0; const a = []; for await (const c of q) { if ((n += c.length) > 100_000) throw new Bad(413, "That is too large."); a.push(c); }
  try { return JSON.parse(Buffer.concat(a)); } catch { throw new Bad(400, "That is not valid JSON."); }
}
async function sound(q, max) { // raw 16 kHz 16-bit sound
  if (q.headers["content-type"] !== "application/octet-stream") throw new Bad(415, "Send sound."); if (+q.headers["content-length"] > max) throw new Bad(413, "That recording is too long.");
  let n = 0; const a = []; for await (const c of q) { if ((n += c.length) > max) throw new Bad(413, "That recording is too long."); a.push(c); } const b = Buffer.concat(a); return b.subarray(0, b.length & ~1);
}
const need = async id => await db.call(id) || (() => { throw new Bad(404, "Call not found."); })();
const lines = c => c.turns.map((t, i) => ({ voice: voiceFor(t.who, c.s.caller), phone: t.who === "customer", speed: t.speed, text: c.review.edits[i] || t.text || "...", audio: t.audio && !c.review.edits[i] && db.REC.test(t.audio.file) ? { ...t.audio, file: db.SOUND + t.audio.file } : null }));
const card = c => ({ id: c.id, title: c.s.title, brand: c.s.brand, caller: c.s.caller, purpose: c.s.purpose, kind: c.s.kind, risk: c.s.risk, heldout: !!c.s.heldout, script: c.script, seed: c.seed, outcome: c.outcome, needsHuman: c.s.needsHuman, findings: c.findings, edits: Object.keys(c.review.edits).length, flags: c.review.flags.length, verdict: c.review.verdict, tags: c.tags && { ...c.tags, ...Object.fromEntries(Object.entries(c.review.tags || {}).filter(([, v]) => v)), corrected: Object.values(c.review.tags || {}).some(Boolean) }, source: c.source, value: +(/Rs\.? ?([\d,]+)/.exec((c.s.facts || "").split("\n").slice(1).join(" "))?.[1] || "").replace(/,/g, "") || null, replyMs: c.turns.map(t => t.modelMs).filter(Boolean), health: (({ log, ...x }) => x)(health(c)) });
async function sounds(c) { // how each customer line sounded, against that caller's first line
  let base = null; const out = []; for (const t of c.turns) { if (t.who === "agent") { out.push({}); continue; } let m = null; if (t.audio && db.REC.test(t.audio.file)) try { m = measure(await raw(db.SOUND + t.audio.file, t.audio.a, t.audio.b)); } catch {} if (m) m.words = words(t.text).length; out.push({ ...tone(t.text, m, base), want: want(t.text), level: m }); base ??= m; } return out;
}
async function full(c) {
  const ear = await sounds(c);
  const r = await render(lines(c)), fixed = c.turns.map((t, i) => ({ ...t, text: c.review.edits[i] || t.text }));
  return { ...card(c), health: health(c), facts: c.s.facts, model: c.model, review: c.review, total: r.total, now: checkTurns(fixed, c.s), turns: c.turns.map((t, i) => ({ ...t, ...r.clips[i], ...ear[i], shown: fixed[i].text })) };
}
let queue = Promise.resolve(), waiting = 0; const live = new Map(); // calls happening right now
const model = async f => { if (!await modelReady()) throw new Bad(503, "The local model isn't running. Open Ollama, then try again."); if (waiting >= 6) throw new Bad(429, "The model is busy. Try again in a moment."); waiting++; const r = queue.then(f); queue = r.catch(() => {}); try { return await r; } finally { waiting--; } }; // one job at a time, a few may wait
const talk = id => { const l = live.get(id); if (!l) throw new Bad(404, "That call has ended. Start a new one."); return l; };
async function answer(l) { const t0 = Date.now(), r = await model(async () => agentReply(await script(l.version), l.s, l.turns, l.seed, guarded(l.version))); const last = l.turns.at(-1); if (MANNER[last?.tone]) r.speed = MANNER[last.tone].speed; l.turns.push(r); await clip(voiceFor("agent"), r.text, r.speed); return { turn: r, n: l.turns.length - 1, ms: Date.now() - t0, over: ["transfer_to_human", "end_call"].includes(r.action) }; }
const heard = async buf => (await hear(buf)).map(p => ({ ...p, text: toRoman(p.text) }));
const routes = [
  ["GET", /^\/api\/calls$/, async () => ({ calls: (await db.calls()).map(card), model: MODEL, reasons: db.REASONS, actions: ACTIONS, purposes: PURPOSES, results: RESULTS, why: REASONS, voice: engine() })],
  ["GET", /^\/api\/calls\/([\w.-]+)$/, async (q, [id]) => full(await need(id))],
  ["PUT", /^\/api\/calls\/([\w.-]+)\/review$/, async (q, [id]) => { const c = await need(id); await db.saveReview(id, db.cleanReview(await body(q), c.turns)); return full(await need(id)); }],
  ["DELETE", /^\/api\/calls\/([\w.-]+)$/, async (q, [id]) => { if (!await db.removeCall(id)) throw new Bad(404, "Only calls you added can be deleted."); return { ok: true }; }],
  ["POST", /^\/api\/calls\/([\w.-]+)\/tag$/, async (q, [id]) => { const c = await need(id); const g = await model(() => tag(c.turns)); await need(id); await db.saveTags(id, g); return card(await need(id)); }],
  ["GET", /^\/api\/live$/, async () => ({ ready: await modelReady(), voice: engine(), scenarios: scenarios.map(s => ({ id: s.id, title: s.title, brand: s.brand, kind: s.kind, facts: s.facts, lines: s.lines })) })],
  ["POST", /^\/api\/live$/, async q => { const n = String((await body(q))?.scenario), s = Object.hasOwn(byId, n) && byId[n]; if (!s) throw new Bad(400, "Pick a situation."); if (live.size > 5) live.delete(live.keys().next().value); const id = randomUUID(), l = { s, turns: [], seed: Math.floor(Math.random() * 1e6), version: "v4" }; const r = await answer(l); live.set(id, l); warmEar(); model(async () => warmModel(await script(l.version), s)).catch(() => {}); return { id, ...r }; }],
  ["POST", /^\/api\/live\/([\w-]{36})\/say$/, async (q, [id]) => { const l = talk(id); if (l.turns.length > 60) throw new Bad(400, "That's a long call. End it and start another."); if (l.wait) throw new Bad(429, "Meera is still answering."); l.wait = true; try {
      let t; const t0 = Date.now(); if (/json/.test(q.headers["content-type"] || "")) t = { who: "customer", text: db.clean((await body(q))?.text, 400) };
      else { const b = await sound(q, 16000 * 2 * 40), parts = await heard(b), text = parts.map(p => p.text).join(" ").replace(/\s+/g, " ").trim(); if (text) t = { who: "customer", text: db.clean(text, 400), audio: { file: await db.saveSound(b), a: 0, b: b.length / 32000 }, ...(echo(text) ? { unclear: true, echo: true } : Math.min(...parts.map(p => p.sure)) < .45 ? { unclear: true } : {}) }; if (t) { const m = measure(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); if (m) { m.words = words(t.text).length; t.level = m; } } }
      if (!t?.text) return { heard: "" }; const ear = tone(t.text, t.level, l.base); l.base ??= t.level; t.tone = ear.tone; t.want = want(t.text); const ms = Date.now() - t0; l.turns.push(t); try { return { heard: t.text, listenMs: ms, ...ear, want: want(t.text), unclear: !!t.unclear, ...await (async () => { const r = await answer(l); r.turn.waitMs = Date.now() - t0; return r; })() }; } catch (e) { l.turns.pop(); throw e; } } finally { l.wait = false; } }],
  ["POST", /^\/api\/live\/([\w-]{36})\/end$/, async (q, [id]) => { const l = talk(id); live.delete(id); if (l.turns.length < 2) throw new Bad(400, "Nothing was said, so there's nothing to save."); return { id: await db.addCall({ live: l.s.id, title: l.s.title, brand: l.s.brand, facts: l.s.facts, source: "You were the caller", model: MODEL, turns: l.turns }) }; }],
  ["POST", /^\/api\/own\/read$/, async q => { const l = parseTranscript((await body(q))?.text); if (!l.length) throw new Bad(400, "No lines found. Start each line with “Agent:” or “Customer:”."); return { lines: l }; }],
  ["POST", /^\/api\/own\/listen$/, async q => { const two = q.headers["x-channels"] === "2", b = await sound(q, 16000 * 2 * 60 * 12 * (two ? 2 : 1)), half = b.length >> 2 << 1, ch = two ? [b.subarray(0, half), b.subarray(half)] : [b], parts = []; for (const c of ch) parts.push(await hear(Buffer.from(c), { beam: 3 })); const f = []; for (const c of ch) f.push(await db.saveSound(c)); const out = draftLines(parts).map(l => ({ ...l, file: two && l.who === "customer" ? f[1] : f[0] })); if (!out.length) throw new Bad(400, "No speech was found in that recording."); return { lines: out, guessed: !two }; }],
  ["POST", /^\/api\/own$/, async q => { const b = await body(q), title = db.clean(b?.title, 80) || "My call", turns = (Array.isArray(b?.lines) ? b.lines : []).slice(0, 120).map(l => ({ who: l?.who === "agent" ? "agent" : "customer", text: db.clean(l?.text, 600).replace(/\s+/g, " "), ...(l?.transfer ? { action: "transfer_to_human" } : {}), ...(db.REC.test(l?.file || "") && l.b > l.a && l.a >= 0 && l.b < 7200 ? { audio: { file: l.file, a: +l.a, b: +l.b } } : {}) })).filter(l => l.text); if (!turns.some(t => t.who === "agent")) throw new Bad(400, "Mark at least one line as the agent."); return { id: await db.addCall({ title, brand: db.clean(b?.brand, 40) || "Your call", facts: db.clean(b?.facts, 3000), source: turns.some(t => t.audio) ? "From a recording" : "From a transcript", turns }) }; }],
  ["GET", /^\/api\/platforms$/, async () => ({ platforms: Object.entries(platforms).map(([id, p]) => ({ id, name: p.name, needsAgent: p.needsAgent, ready: !!p.key() })) })],
  ["POST", /^\/api\/platforms\/(bolna|vapi)\/(list|import)$/, async (q, [p, what]) => { const x = platforms[p], b = await body(q); if (!x.key()) throw new Bad(400, `Add your ${x.name} key to the .env file first.`); if (what === "list") return { calls: await x.list(db.clean(b?.agent, 64)) }; const r = await x.one(db.clean(b?.id, 64)), turns = parseTranscript(r.transcript); if (!turns.some(t => t.who === "agent")) throw new Bad(400, "That call has no transcript."); if (r.transferred) turns.findLast(t => t.who === "agent").action = "transfer_to_human"; return { id: await db.addCall({ title: `${x.name} call, ${String(r.at || "").slice(0, 10)}`, brand: x.name, facts: db.clean(b?.facts, 3000), source: `Imported from ${x.name}`, health: r.health, turns }) }; }],
  ["GET", /^\/api\/fixes$/, async () => ({ fixes: await db.fixes(), lines: fix.LINES })],
  ["POST", /^\/api\/fixes$/, async q => fix.create(await body(q) || {})],
  ["POST", /^\/api\/fixes\/([\w-]{36})\/run$/, async (q, [id]) => { const i = (await body(q))?.row; if (!Number.isInteger(i)) throw new Bad(400, "Pick a call."); return model(() => fix.run(id, i)); }],
  ["POST", /^\/api\/fixes\/([\w-]{36})\/approve$/, async (q, [id]) => { await body(q); return fix.approve(id); }],
  ["GET", /^\/api\/passrate$/, async () => ({ scripts: await db.passrate(), calls: QUICK.map(id => ({ id, title: byId[id].title })) })],
  ["POST", /^\/api\/passrate$/, async q => { const b = await body(q); if (!SCRIPTS.includes(b?.script)) throw new Bad(400, "Pick a script."); if (!QUICK.includes(b.call) || !Number.isInteger(b.run) || b.run < 1 || b.run > 20) throw new Bad(400, "Pick a call."); const r = await model(async () => trial(await script(b.script), b.script, byId[b.call], b.run));
    return db.changePassrate(d => { const x = b.fresh === true || !d[b.script] ? d[b.script] = { rows: [] } : d[b.script]; x.at = new Date().toISOString(); x.rows = [...x.rows.filter(y => y.id !== r.id || y.run !== r.run), r]; return x; }); }],
  ["POST", /^\/api\/checker\/start$/, async q => people.start((await body(q))?.name)],
  ["POST", /^\/api\/checker\/answer$/, async q => people.answer(await body(q) || {})],
  ["POST", /^\/api\/checker\/results$/, async q => people.results((await body(q))?.name)],
  ["GET", /^\/api\/rules$/, async () => ({ ready: await modelReady(), sets: (await db.ruleSets()).map(s => ({ ...s, table: cr.table(s) })) })],
  ["POST", /^\/api\/rules$/, async q => { const b = await body(q), notes = db.clean(b?.notes, 6000), name = db.clean(b?.name, 60) || "Client"; if (notes.length < 20) throw new Bad(400, "Paste the client's notes first."); const found = await model(() => cr.readNotes(notes)); if (!found.length) throw new Bad(400, "No rules were found in those notes."); return db.changeRules(l => { if (l.length >= 20) throw new Bad(400, "Delete an old set first."); const s = { id: randomUUID(), name, at: new Date().toISOString(), notes, instructions: "", approved: false, rules: found.map(r => ({ id: randomUUID(), ...r })), checks: {}, told: {} }; l.unshift(s); return { id: s.id }; }); }],
  ["PUT", /^\/api\/rules\/([\w-]{36})$/, async (q, [id]) => { const b = await body(q), rules = (Array.isArray(b?.rules) ? b.rules : []).slice(0, 15).map(r => ({ id: String(r?.id || ""), text: db.clean(r?.text, 300).replace(/\s+/g, " ") })).filter(r => r.text), instructions = db.clean(b?.instructions, 8000); if (!rules.length) throw new Bad(400, "Keep at least one rule."); return db.changeRules(l => { const s = l.find(s => s.id === id); if (!s) throw new Bad(404, "Not found."); const was = new Map(s.rules.map(r => [r.id, r])); s.rules = rules.map(r => was.get(r.id)?.text === r.text ? was.get(r.id) : { id: randomUUID(), text: r.text, quote: was.get(r.id)?.quote || "", found: was.get(r.id)?.found || false }); if (instructions !== s.instructions) s.told = {}; s.instructions = instructions; s.approved = true; return { ok: true }; }); }],
  ["DELETE", /^\/api\/rules\/([\w-]{36})$/, async (q, [id]) => db.changeRules(l => { const i = l.findIndex(s => s.id === id); if (i < 0) throw new Bad(404, "Not found."); l.splice(i, 1); return { ok: true }; })],
  ["POST", /^\/api\/rules\/([\w-]{36})\/check$/, async (q, [id]) => { const b = await body(q), c = await need(String(b?.call)), s = (await db.ruleSets()).find(s => s.id === id); if (!s) throw new Bad(404, "Not found."); if (!s.approved) throw new Bad(400, "Check the rules first, then save them."); if (cr.script(c.turns).length > 9000) throw new Bad(400, "That call is too long to check here."); const g = c.s.kind === "own" ? "own" : c.script; if (s.group !== g) s.told = {}; const out = {}; for (const r of s.rules) out[r.id] = await model(() => cr.judge(c.turns, r.text, undefined, c.s.facts));
    const said = s.instructions || (c.s.kind === "own" ? "" : `${await script(c.script)}\n${c.s.facts}`), told = {}; if (said) for (const r of s.rules) if (out[r.id].broken && !s.told?.[r.id]) told[r.id] = await model(() => cr.told(r.text, said));
    await db.changeRules(l => { const x = l.find(x => x.id === id); if (!x) return; const keep = new Set(x.rules.map(r => r.id)), only = o => Object.fromEntries(Object.entries(o).filter(([k]) => keep.has(k))); if (x.group !== g) { x.checks = {}; x.told = {}; x.group = g; } for (const v of Object.values(out)) if (v.line) v.said = c.turns[v.line - 1].text.slice(0, 300); (x.checks ??= {})[c.id] = only(out); x.told = { ...x.told, ...only(told) }; }); return { broken: Object.values(out).filter(x => x.broken).length }; }],
  ["GET", /^\/api\/noisy$/, async () => ({ ...await db.noisy(), kinds: KINDS, levels: LEVELS, calls: CALLS, ready: engine() === "Kokoro" && await modelReady() })],
  ["POST", /^\/api\/noisy$/, async q => { const b = await body(q); if (!CALLS.includes(b?.call) || !Object.hasOwn(KINDS, b.kind) || !Object.hasOwn(LEVELS, b.level)) throw new Bad(400, "Pick a call and a noise."); const r = await model(async () => noisyCall(await loadScript("v4"), "v4", byId[b.call], b.kind, b.level)); return db.changeNoisy(d => { d.at = new Date().toISOString(); d.rows = [...d.rows.filter(x => x.call !== r.call || x.kind !== r.kind || x.level !== r.level), r]; return r; }); }],
  ["GET", /^\/api\/results$/, async () => ({ results: await db.results() })],
  ["GET", /^\/api\/scripts$/, async () => ({ v1: await loadScript("v1"), v2: await loadScript("v2").catch(() => ""), draft: await script("draft").catch(() => ""), ready: await modelReady() })],
  ["PUT", /^\/api\/scripts\/draft$/, async q => { const t = db.clean((await body(q))?.text, 6000); if (t.length < 20) throw new Bad(400, "A script needs at least 20 characters."); await db.saveDraft(t); return { ok: true }; }],
  ["GET", /^\/api\/tests$/, async () => ({ tests: await db.tests(), ready: await modelReady() })],
  ["POST", /^\/api\/tests$/, async q => {
    const b = await body(q), c = await need(String(b?.call)), i = Math.trunc(b?.turn), t = c.turns[i]; if (t?.who !== "agent") throw new Bad(400, "Pick a line the agent said.");
    const x = { id: randomUUID(), call: c.id, title: c.s.title, turn: i, heard: t.text, better: c.review.edits[i] || "", mustSay: db.clean(b.mustSay, 80), mustNotSay: db.clean(b.mustNotSay, 80), action: ACTIONS.includes(b.action) ? b.action : "", last: {} };
    if (!x.mustSay && !x.mustNotSay && !x.action) throw new Bad(400, "Add at least one rule, so the test can pass or fail.");
    return db.changeTests(l => { if (l.length >= 200) throw new Bad(400, "200 tests is the limit."); l.unshift(x); return x; }); }],
  ["DELETE", /^\/api\/tests\/([\w-]{36})$/, async (q, [id]) => db.changeTests(l => { const i = l.findIndex(t => t.id === id); if (i < 0) throw new Bad(404, "Test not found."); l.splice(i, 1); return { ok: true }; })],
  ["POST", /^\/api\/tests\/([\w-]{36})\/run$/, async (q, [id]) => {
    const v = (await body(q))?.script; if (!SCRIPTS.includes(v)) throw new Bad(400, "Pick a script."); const t = (await db.tests()).find(t => t.id === id); if (!t) throw new Bad(404, "Test not found.");
    return model(async () => {
      const c = await need(t.call), r = await agentReply(await script(v), c.s, c.turns.slice(0, t.turn), Math.floor(Math.random() * 1e6), guarded(v)), why = [], has = p => (" " + words(r.text).join(" ") + " ").includes(" " + words(p).join(" ") + " ");
      if (t.mustSay && !has(t.mustSay)) why.push(`Didn't say “${t.mustSay}”.`); if (t.mustNotSay && has(t.mustNotSay)) why.push(`Said “${t.mustNotSay}”.`); if (t.action && r.action !== t.action) why.push(`Action was “${r.action.replaceAll("_", " ")}”, not “${t.action.replaceAll("_", " ")}”.`);
      const last = { pass: !why.length, why, text: r.text, action: r.action, at: new Date().toISOString() }; await db.changeTests(l => { const y = l.find(y => y.id === id); if (y) y.last[v] = last; }); return last;
    }); }],
];
export const server = http.createServer(async (q, res) => {
  const send = (code, type, data) => { res.writeHead(code, { ...HEAD, ...(code === 413 ? { Connection: "close" } : {}), "Content-Type": type + (type.startsWith("audio") ? "" : "; charset=utf-8") }); res.end(data); };
  try {
    if (!HOSTS.has(q.headers.host)) throw new Bad(403, "Open this from localhost."); // stops other sites reaching it through DNS tricks
    if (q.method !== "GET" && (!q.headers.origin || !HOSTS.has(q.headers.origin.replace(/^http:\/\//, "")))) throw new Bad(403, "Blocked: that came from another site.");
    const link = q.method === "GET" && q.url.split("?")[0] === "/" && q.headers["sec-fetch-mode"] === "navigate" && q.headers["sec-fetch-dest"] === "document"; // someone clicked a link to the front page, which holds no call data
    if (!link && !["same-origin", "none", undefined].includes(q.headers["sec-fetch-site"])) throw new Bad(403, "Blocked: that came from another site."); // GETs too: audio starts a voice process
    const path = q.url.split("?")[0], f = q.method === "GET" && FILES[path]; if (f) return send(200, f[1], await readFile(new URL("public/" + f[0], import.meta.url)));
    const a = q.method === "GET" && /^\/api\/calls\/([\w.-]+)\/audio$/.exec(path); if (a) return send(200, "audio/wav", (await render(lines(await need(a[1])))).wav());
    const v = q.method === "GET" && /^\/api\/live\/([\w-]{36})\/audio\/(\d{1,2})$/.exec(path); if (v) { const t = talk(v[1]).turns[+v[2]]; if (!t) throw new Bad(404, "Not found."); return send(200, "audio/wav", wav(t.audio ? await cut(db.SOUND + t.audio.file, 0, t.audio.b) : await clip(voiceFor(t.who), t.text, t.speed))); }
    const rep = q.method === "GET" && /^\/api\/report\/(all|own|v[1-4])\.csv$/.exec(path); if (rep) return send(200, "text/csv", csv((await db.calls()).filter(c => rep[1] === "all" || (c.s.kind === "own" ? "own" : c.script) === rep[1])));
    if (q.method === "GET" && path === "/api/live/ji") return send(200, "audio/wav", wav(await clip(voiceFor("agent"), "Ji.")));
    const z = q.method === "GET" && /^\/api\/noisy\/(quiet|traffic|crowd|tv)\/(low|medium|high)\/audio$/.exec(path); if (z) return send(200, "audio/wav", wav(await noisy(voiceFor("customer", "Farah"), byId["delivery-date"].lines[1], z[1], z[2], 7)));
    for (const [m, re, fn] of routes) { const x = q.method === m && re.exec(path); if (x) return send(200, "application/json", JSON.stringify(await fn(q, x.slice(1)))); }
    throw new Bad(404, "Not found.");
  } catch (e) { if (!e.code || typeof e.code !== "number") console.error(e); if (!res.headersSent) send(typeof e.code === "number" ? e.code : 500, "application/json", JSON.stringify({ error: typeof e.code === "number" ? e.message : "Something went wrong here. Check the terminal." })); }
});
const sweep = () => db.sweep(new Set([...live.values()].flatMap(l => l.turns.map(t => t.audio?.file)))).catch(console.error); sweep(); setInterval(sweep, 6e5).unref();
server.requestTimeout = 60000; for (const x of ["SIGINT", "SIGTERM"]) process.on(x, () => { stopVoice(); process.exit(0); });
server.listen(PORT, "127.0.0.1", () => console.log(`Voice Call QA Lab: http://localhost:${PORT}`));
