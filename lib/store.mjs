import { readFile, writeFile, readdir, mkdir, rename, rm, stat } from "node:fs/promises";
import { randomUUID, randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PURPOSES, RESULTS, REASONS as WHY } from "./tagger.mjs";
import { byId } from "./scenarios.mjs";
import { checkTurns, outcome } from "./checks.mjs";
const own = process.env.QA_DATA || process.env.QA_HOME && process.env.QA_HOME.replace(/\/?$/, "/data/"), D = own ? pathToFileURL(own.replace(/\/?$/, "/")) : new URL("../data/", import.meta.url);
const RUNS = new URL("../data/runs/", import.meta.url);
export const ID = /^(?:[a-z][a-z-]{1,40}\.(?:v\d|draft)|(?:own|live)-[a-z0-9]{8}\.(?:own|live))\.\d{1,2}$/, OWN = /^(own|live)-/;
export const SOUND = fileURLToPath(new URL("recordings/", D));
const json = async (u, d) => { try { return JSON.parse(await readFile(u, "utf8")); } catch (e) { if (e.code === "ENOENT") return d; throw e; } };
const save = async (u, v) => { await mkdir(new URL(".", u), { recursive: true }); const t = new URL(u.href + "." + randomUUID() + ".tmp"); await writeFile(t, JSON.stringify(v, null, 1)); await rename(t, u); };
let chain = Promise.resolve(); const locked = f => (chain = chain.then(f, f)); // one write at a time
const EMPTY = { edits: {}, flags: [], tags: {}, verdict: null, note: "" };
export const review = async id => ({ ...EMPTY, ...await json(new URL(`reviews/${id}.json`, D), {}) });
export async function call(id) {
  if (!ID.test(id)) return null;
  if (OWN.test(id)) {
    const c = await json(new URL(`calls/${id}.json`, D), null); if (!c) return null; const live = c.live && byId[c.live], s = { title: c.title, brand: c.brand, caller: "Caller", purpose: c.source, kind: "own", live: !!c.live, facts: c.facts || "", noActions: !c.live, secrets: live?.secrets, mustNotAgree: live?.mustNotAgree };
    return { ...c, s, scenario: id, script: c.live ? "live" : "own", seed: 1, findings: checkTurns(c.turns, s), outcome: outcome(c.turns, s), review: await review(id), tags: await tags(id) };
  }
  const run = await json(new URL(id + ".json", RUNS), null); if (!run) return null;
  const s = byId[run.scenario]; return s && { ...run, s, findings: checkTurns(run.turns, s), outcome: outcome(run.turns, s), review: await review(id), tags: await tags(id) };
}
export async function calls() { const ids = (await readdir(RUNS)).filter(f => ID.test(f.replace(/\.json$/, ""))).map(f => f.slice(0, -5)); const own = (await readdir(new URL("calls/", D)).catch(() => [])).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5)); return (await Promise.all([...own, ...ids].map(call))).filter(Boolean); }
const tags = async id => await json(new URL(`tags/${id}.json`, D), null) || await json(new URL(`../data/tags/${id}.json`, import.meta.url), null);
export const saveTags = (id, t) => locked(() => save(new URL(`tags/${id}.json`, D), t));
export async function addCall(c) { const id = `${c.live ? "live" : "own"}-${randomBytes(4).toString("hex")}.${c.live ? "live" : "own"}.1`; await locked(() => save(new URL(`calls/${id}.json`, D), { id, at: new Date().toISOString(), ...c })); return id; }
export async function removeCall(id) {
  if (!ID.test(id) || !OWN.test(id)) return false; const c = await json(new URL(`calls/${id}.json`, D), null); if (!c) return false;
  for (const f of new Set(c.turns.map(t => t.audio?.file).filter(Boolean))) if (REC.test(f)) await rm(SOUND + f, { force: true });
  for (const k of ["calls", "reviews", "tags"]) await rm(new URL(`${k}/${id}.json`, D), { force: true }); return true;
}
export const REC = /^[0-9a-f-]{36}\.pcm$/;
export async function saveSound(buf) { await mkdir(SOUND, { recursive: true }); const f = randomUUID() + ".pcm"; await writeFile(SOUND + f, buf, { mode: 0o600 }); return f; }
export async function sweep(keep = new Set()) { // sound that never became a saved call is deleted after an hour
  const used = new Set((await calls()).flatMap(c => c.turns.map(t => t.audio?.file))); for (const f of await readdir(SOUND).catch(() => [])) if (REC.test(f) && !used.has(f) && !keep.has(f) && Date.now() - (await stat(SOUND + f)).mtimeMs > 36e5) await rm(SOUND + f, { force: true });
}
const text = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u200b\u202a-\u202e\u2060-\u2069]/g, "").trim().slice(0, n) : "";
export const clean = text;
export const REASONS = ["Wrong promise", "Needless transfer", "Missed the question", "Unsafe", "Tone", "Other"];
export function cleanReview(b, turns) {
  const n = turns.length, edits = {}, pt = p => ({ turn: Math.trunc(p?.turn), at: Math.min(1, Math.max(0, +p?.at || 0)) }), good = p => p.turn >= 0 && p.turn < n;
  for (const [k, v] of Object.entries(b?.edits || {})) { const i = +k, t = text(v, 600).replace(/\s+/g, " "); if (Number.isInteger(i) && turns[i]?.who === "agent" && t && t !== turns[i].text) edits[i] = t; }
  const flags = (Array.isArray(b?.flags) ? b.flags : []).slice(0, 60).map(f => ({ id: text(f?.id, 40) || randomUUID(), from: pt(f?.from), to: pt(f?.to), reason: REASONS.includes(f?.reason) ? f.reason : "Other", note: text(f?.note, 400) })).filter(f => good(f.from) && good(f.to));
  const pick = (v, l) => l.includes(v) ? v : undefined, g = b?.tags || {}, tags = { purpose: pick(g.purpose, PURPOSES), result: pick(g.result, RESULTS), reason: pick(g.reason, WHY) };
  return { edits, flags, tags, verdict: ["pass", "fail"].includes(b?.verdict) ? b.verdict : null, note: text(b?.note, 1000) };
}
export const saveReview = (id, r) => locked(() => save(new URL(`reviews/${id}.json`, D), r));
const T = new URL("tests.json", D); export const tests = () => json(T, []);
export const changeTests = f => locked(async () => { const l = await tests(), r = f(l); await save(T, l); return r; });
const F = new URL("fixes.json", D); export const fixes = () => json(F, []);
export const changeFixes = f => locked(async () => { const l = await fixes(), r = f(l); await save(F, l); return r; });
const K = new URL("checker.json", D); export const checker = () => json(K, { items: [], people: [] });
export const changeChecker = f => locked(async () => { const d = await checker(), r = f(d); await save(K, d); return r; });
const PR = new URL("passrate.json", D), NZ = new URL("noisy.json", D); export const passrate = () => json(PR, {}), noisy = () => json(NZ, { rows: [] });
export const changePassrate = f => locked(async () => { const d = await passrate(), r = f(d); await save(PR, d); return r; });
export const changeNoisy = f => locked(async () => { const d = await noisy(), r = f(d); await save(NZ, d); return r; });
const CR = new URL("rules.json", D); export const ruleSets = () => json(CR, []);
export const changeRules = f => locked(async () => { const l = await ruleSets(), r = f(l); await save(CR, l); return r; });
const S = new URL("draft.json", D); export const draft = async () => (await json(S, { text: "" })).text; export const saveDraft = t => locked(() => save(S, { text: t }));
export const results = () => json(new URL("../data/results.json", import.meta.url), null);
