// Check the Checker: people judge the same calls without seeing the tool's answer, then the two are compared (the idea comes from Calibrate).
import { createHash } from "node:crypto"; import * as db from "./store.mjs";
const fail = (m, code = 400) => { throw Object.assign(new Error(m), { code }); }, rank = id => createHash("sha256").update("check-1:" + id).digest("hex");
export function pick(all, n = 20) { // half the tool calls bad, half it calls fine, no situation more than twice, in a mixed order
  const l = all.filter(c => c.s.kind !== "own" && c.turns.length > 2).sort((a, b) => rank(a.id) < rank(b.id) ? -1 : 1), used = {}, out = [], bad = c => c.findings.some(f => f.level === "serious");
  for (const want of [true, false]) { let k = 0; for (const c of l) if (k < n / 2 && bad(c) === want && (used[c.scenario] || 0) < 2) { used[c.scenario] = (used[c.scenario] || 0) + 1; out.push(c); k++; } }
  return out.sort((a, b) => rank("order" + a.id) < rank("order" + b.id) ? -1 : 1).map(c => ({ id: c.id, title: c.s.title, brand: c.s.brand, facts: c.s.facts, turns: c.turns.map(({ who, text, action }) => ({ who, text, action })), tool: bad(c), why: [...new Set(c.findings.filter(f => f.level === "serious").map(f => f.label))] }));
}
const who = v => db.clean(v, 30).replace(/\s+/g, " ") || fail("Type your first name."), same = (a, b) => a.toLowerCase() === b.toLowerCase();
export async function start(name) {
  const n = who(name), items = pick(await db.calls()); return db.changeChecker(d => { if (!d.items.length) d.items = items; let p = d.people.find(p => same(p.name, n)); if (!p) { if (d.people.length >= 12) fail("12 people is the limit."); p = { name: n, answers: [] }; d.people.push(p); }
    return { name: p.name, items: d.items.map(({ tool, why, ...x }) => x), answers: p.answers }; });
}
export async function answer(b) {
  const n = who(b.name); if (![true, false].includes(b.bad)) fail("Choose yes or no.");
  return db.changeChecker(d => { const p = d.people.find(p => same(p.name, n)); if (!p || !d.items.some(i => i.id === b.id)) fail("Start first."); const a = { id: b.id, bad: b.bad, note: db.clean(b.note, 300) }, i = p.answers.findIndex(x => x.id === b.id); i < 0 ? p.answers.push(a) : p.answers[i] = a; return { done: p.answers.length, of: d.items.length }; });
}
// How often two sets of yes/no answers match, and how much better than guessing that is (Cohen's kappa).
export function agree(pairs) {
  const n = pairs.length; if (!n) return null; const same = pairs.filter(([a, b]) => a === b).length / n, a = pairs.filter(p => p[0]).length / n, b = pairs.filter(p => p[1]).length / n, chance = a * b + (1 - a) * (1 - b); return { n, same, chance, kappa: chance === 1 ? null : (same - chance) / (1 - chance) };
}
export function compare(d) {
  const done = d.people.filter(p => p.answers.length === d.items.length && d.items.length), of = (p, id) => p.answers.find(a => a.id === id).bad;
  const people = done.map(p => ({ name: p.name, ...agree(d.items.map(i => [i.tool, of(p, i.id)])) })), pairs = done.flatMap((p, i) => done.slice(i + 1).map(q => ({ a: p.name, b: q.name, ...agree(d.items.map(i => [of(p, i.id), of(q, i.id)])) })));
  const rows = d.items.map(i => { const yes = done.filter(p => of(p, i.id)).length, human = yes * 2 === done.length ? null : yes * 2 > done.length; return { id: i.id, title: i.title, tool: i.tool, why: i.why, yes, of: done.length, human, notes: done.map(p => p.answers.find(a => a.id === i.id).note).filter(Boolean) }; }), clear = rows.filter(r => r.human !== null);
  return { people, pairs, waiting: d.people.filter(p => !done.includes(p)).map(p => ({ name: p.name, done: p.answers.length })), total: d.items.length, split: rows.length - clear.length, caught: clear.filter(r => r.human && r.tool).length, missed: clear.filter(r => r.human && !r.tool).length, alarms: clear.filter(r => !r.human && r.tool).length, fine: clear.filter(r => !r.human && !r.tool).length, rows };
}
export async function results(name) { const d = await db.checker(), p = d.people.find(p => same(p.name, who(name))); if (!p || p.answers.length < d.items.length || !d.items.length) fail("Finish all the calls first, so the tool's answers can't influence yours."); return compare(d); }
