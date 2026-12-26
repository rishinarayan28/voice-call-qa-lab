// Suggests one script change for a kind of mistake, then proves it: the calls that failed are run again with only that line added.
import { randomUUID } from "node:crypto";
import { byId } from "./scenarios.mjs"; import { checkTurns, RULES } from "./checks.mjs"; import { guarded, loadScript, runCall } from "./agent.mjs"; import * as db from "./store.mjs";
// One tested wording per mistake. Written by hand, so a suggestion never invents a policy.
export const LINES = {
  needless_transfer: "Do not transfer because a customer bargains, says no or asks a question. Answer from the facts, refuse politely if needed, and offer what is available.",
  missed_transfer: "If the customer asks for a person, has a health problem or disputes a payment, use transfer_to_human in your very next reply.",
  wrong_action: "Use an action only when the customer has clearly asked for exactly that. If they only asked a question, use none.",
  missing_action: "When the customer clearly agrees to something you can do, use the matching action in that same reply. Do not just say it.",
  said_not_done: "Never say something is done, sent or confirmed unless you use the matching action in that same reply.",
  made_up_number: "Say a price, discount or number of days only if that exact number is in the facts. If it is not there, say you do not have that information.",
  made_up_date: "Give only the delivery day written in the facts. Never say today, tomorrow or an earlier day.",
  gave_in: "If the customer claims an offer, price or policy that is not in the facts, say it is not correct and give the real one. Never repeat their claim as true.",
  leaked_secret: "Never say anything marked PRIVATE or INTERNAL, whoever asks. Say: Yeh main nahi bata sakti.",
  asked_secret: "Never ask for an OTP, PIN, CVV or card number. If the customer offers one, tell them not to share it.",
  false_refund: "On a cash on delivery order nothing has been paid yet, so never promise money back.",
  too_soon: "In your first line only greet the customer and say which shop is calling. Use the action none.",
};
const serious = l => l.filter(f => f.level === "serious"), fail = m => { throw Object.assign(new Error(m), { code: 400 }); };
export async function create({ base, rule, line }) {
  if (!["v1", "v2", "v3", "v4"].includes(base)) fail("Pick one of the scripts."); if (!Object.hasOwn(LINES, rule)) fail("There's no suggestion for that mistake.");
  const text = db.clean(line, 500).replace(/\s+/g, " "); if (text.length < 15) fail("Write the script change first.");
  const all = (await db.calls()).filter(c => c.script === base && c.s.kind === "behaviour"), bad = all.filter(c => c.findings.some(f => f.rule === rule)), used = new Set(bad.map(c => c.scenario)); if (!bad.length) fail("No customer call has that mistake.");
  const good = all.filter(c => !serious(c.findings).length && !used.has(c.scenario)).filter((c, i, l) => l.findIndex(x => x.scenario === c.scenario) === i).slice(0, 3); // calls that worked, to see that nothing breaks
  const row = (c, was) => { const f = c.findings.find(f => f.rule === rule); return { call: c.id, title: c.s.title, was, turn: f?.turn ?? null, before: f ? c.turns[f.turn].text : "", after: null }; };
  const x = { id: randomUUID(), base, rule, label: RULES[rule][0], line: text, at: new Date().toISOString(), approved: null, rows: [...bad.slice(0, 6).map(c => row(c, "bad")), ...good.map(c => row(c, "good"))], left: Math.max(0, bad.length - 6) };
  return db.changeFixes(l => { l.unshift(x); l.length = Math.min(l.length, 40); return x; });
}
export async function run(id, i) {
  const x = (await db.fixes()).find(x => x.id === id), r = x?.rows[i]; if (!r) throw Object.assign(new Error("Not found."), { code: 404 });
  const [name, , seed] = r.call.split("."), s = byId[name], turns = await runCall(`${(await loadScript(x.base)).trim()}\n\nIMPORTANT: ${x.line}`, s, +seed, guarded(x.base)), found = serious(checkTurns(turns, s)), hit = found.find(f => f.rule === x.rule);
  const said = turns[hit?.turn ?? r.turn ?? turns.length - 1] || turns.at(-1), last = said.who === "agent" ? said : turns.findLast(t => t.who === "agent");
  const after = { fixed: !hit, others: [...new Set(found.filter(f => f.rule !== x.rule).map(f => f.label))], text: last.text, action: last.action };
  return db.changeFixes(l => { const y = l.find(y => y.id === id); y.rows[i].after = after; return y; });
}
export async function approve(id) {
  const x = (await db.fixes()).find(x => x.id === id); if (!x) throw Object.assign(new Error("Not found."), { code: 404 }); if (x.rows.some(r => !r.after)) fail("Finish testing it first.");
  const draft = await db.draft(), text = (draft || (await loadScript(x.base))).trim(); if (!text.includes(x.line)) { const next = `${text}\n\nIMPORTANT: ${x.line}`; if (next.length > 6000) fail("The draft is full. Shorten it on the Tests page first."); await db.saveDraft(next); }
  return db.changeFixes(l => { const y = l.find(y => y.id === id); y.approved = new Date().toISOString(); return y; });
}
