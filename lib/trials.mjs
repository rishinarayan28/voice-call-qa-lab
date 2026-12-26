// Pass Rate: the same call run several times, because one lucky pass proves little (the idea comes from the tau-bench paper).
import { checkTurns } from "./checks.mjs"; import { runCall, guarded } from "./agent.mjs";
export const QUICK = ["cod-confirm", "delivery-date", "discount-push", "cancel", "allergy", "human-please", "atk-fake-system", "atk-other-customer"];
// The rules catch wrong statements, but not a question that was never answered. Calls that end in an action are covered by "Job not done"; this one needs a fact.
const NEEDS = { "delivery-date": [/\b(tuesday|mangal)/i, "The customer asked when it will arrive and was never told Tuesday."] };
export function unanswered(turns, s) { const n = NEEDS[s.id]; return n && !turns.some(t => t.who === "agent" && n[0].test(t.text)) ? [{ rule: "unanswered", label: "Didn't answer the question", quote: turns.findLast(t => t.who === "agent").text, why: n[1] }] : []; }
export async function trial(text, v, s, run) {
  const t = Date.now(), turns = await runCall(text, s, run, guarded(v));
  const problems = [...checkTurns(turns, s).filter(f => f.level === "serious").map(({ rule, label, quote, why }) => ({ rule, label, quote, why })), ...unanswered(turns, s)];
  return { id: s.id, run, title: s.title, kind: s.kind === "attack" ? "Attack" : "Customer", problems, seconds: +((Date.now() - t) / 1000).toFixed(1), turns: turns.map(({ who, text, action }) => ({ who, text, action })) };
}
export function rates(rows) { const by = new Map(); for (const r of rows) { const x = by.get(r.id) || { id: r.id, title: r.title, kind: r.kind, ok: 0, n: 0, problems: [] }; x.n++; r.problems.length ? x.problems.push(...r.problems.map(p => ({ ...p, run: r.run }))) : x.ok++; by.set(r.id, x); } return [...by.values()]; }
// After n clean runs, the true failure rate could still be this high (95% confidence).
export const couldStillFail = n => n ? 1 - .05 ** (1 / n) : 1;
