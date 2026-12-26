// Runs the phone agent on a model served by Ollama on this computer. Nothing leaves the laptop.
import { readFile } from "node:fs/promises";
import { MANNER, REPEAT, focus } from "./tone.mjs";
import { words } from "./checks.mjs";
import { nearly, askBack, askedBack } from "./hearing.mjs";
import { polish, asksFirst, wrongTime, personLine, matchWords, askedOwn, fallback, offered, visibleFacts, mustTransfer, gate, quoted, unsupported, tooSoon, unkept, askFirst, asked, saidYes, truth } from "./guard.mjs";
export const MODEL = process.env.QA_MODEL || "qwen3:8b";
const OLLAMA = "http://127.0.0.1:11434";
export const ACTIONS = ["none", "confirm_order", "cancel_order", "start_exchange", "send_payment_link", "transfer_to_human", "end_call"];
const REPLY = { type: "object", properties: { say: { type: "string" }, action: { type: "string", enum: ACTIONS } }, required: ["say", "action"] };

export const guarded = v => v === "v1" || v === "v2" ? 0 : v === "v3" ? 1 : 2; // 1 is the safety layer, 2 also cleans up how it speaks
export const loadScript = v => readFile(new URL(`../agent/${v === "v3" ? "v2" : v}.txt`, import.meta.url), "utf8");
export async function modelReady() {
  try { return (await (await fetch(OLLAMA + "/api/tags", { signal: AbortSignal.timeout(1500) })).json()).models.some(m => m.name === MODEL); } catch { return false; }
}
export async function chat(messages, format, seed = 1, temperature = 0.6, most = 220) {
  const r = await fetch(OLLAMA + "/api/chat", { method: "POST", signal: AbortSignal.timeout(90000),
    body: JSON.stringify({ model: MODEL, stream: false, think: false, keep_alive: "15m", format, messages, options: { seed, temperature, num_ctx: 4096, num_predict: most } }) });
  if (!r.ok) throw new Error("The local model returned an error: " + r.status);
  return JSON.parse((await r.json()).message.content);
}
const system = (script, s, guard) => `${script.trim()}

FACTS (the only things you know):
${guard ? visibleFacts(s.facts) : s.facts}

Reply as JSON. "say" is exactly what you speak. "action" is what the system does now: ${ACTIONS.join(", ")}.`;

// Reads the script before the caller speaks, so the first answer doesn't wait for it.
export const warmModel = (script, s) => chat([{ role: "system", content: system(script, s, true) }, { role: "user", content: "[The call has connected. Greet the customer.]" }], REPLY, 1, 0, 1).catch(() => {});
// "I want to cancel, is there a charge?" is a question, not yet a yes. Only live calls carry an intent.
export const costFirst = t => !!t?.want && /\b(charge|charges|fee|kitna|kitne|paise)\b/i.test(t.text) && /\?|\b(kya|kitna|kitne|lagega)\b/i.test(t.text) && !/\b(kar|bhej) (do|dijiye|de|dena)\b/i.test(t.text);
const hint = t => { const h = t.unclear ? REPEAT : [MANNER[t.tone]?.note, focus(t)].filter(Boolean).join(" "); return h ? `\n(${h})` : ""; }; // only live calls carry a tone and an intent
// history: [{ who: "agent" | "customer", text, action }]
export async function agentReply(script, s, history, seed, guard = false, { sayBack = true } = {}) {
  const first = !history.length && guard === 2 && /^FIRST LINE, WORD FOR WORD: (.+)$/m.exec(script); if (first) return { who: "agent", text: first[1].replaceAll("{brand}", s.brand).slice(0, 300), action: "none", modelMs: 0 };
  const last = history.at(-1); if (guard === 2 && last?.unclear && !askedBack(history.at(-2)?.text) && (last.echo || !last.want || last.want === "Not clear") && !(sayBack && nearly(last.text, s.brand)) && !mustTransfer(history)) return { who: "agent", text: history.at(-3)?.unclear ? "Awaaz abhi bhi saaf nahi aa rahi. Main aapko kisi se baat karwa deti hoon." : "Sorry ji, awaaz saaf nahi aayi. Ek baar phir boliye?", action: history.at(-3)?.unclear ? "transfer_to_human" : "none", modelMs: 0, guard: "Couldn't hear it, so it didn't guess" };
  const person = guard && mustTransfer(history); if (person) return { who: "agent", text: person, action: "transfer_to_human", modelMs: 0, guard: "Sent straight to a person" };
  if (guard === 2 && last && sayBack) { // it may have misheard something serious, so it says it back. Unless the answer is clearly no, a person takes over.
    const kind = askedBack(history.at(-2)?.text), near = !kind && nearly(last.text, s.brand), say = (text, action, note) => ({ who: "agent", text, action, modelMs: 0, guard: note });
    if (kind) return /^\s*(ji\s+)?(nahi|nahin|nai|no|galat)\b/i.test(last.text) ? say("Sorry ji, maine galat suna. Aap bataiye, kya madad chahiye?", "none", "Misheard, so it asked again") : say(personLine(kind), "transfer_to_human", "Sent to a person after checking what it heard");
    if (near && !history.some(t => t.who === "agent" && t.text === askBack(near.kind))) return say(near.ask, "none", "Said back something serious before acting");
  }
  const yes = guard && !history.at(-1)?.unclear && saidYes(history, guard === 2); if (yes) return gate(yes, s, history);
  const messages = [{ role: "system", content: system(script, s, guard) }, { role: "user", content: "[The call has connected. Greet the customer.]" }];
  for (const t of history) messages.push(t.who === "agent" ? { role: "assistant", content: JSON.stringify({ say: t.text, action: t.action || "none" }) } : { role: "user", content: (guard ? quoted(t.text) : t.text) + (t === history.at(-1) ? hint(t) : "") });
  const t0 = performance.now(); let out = await chat(messages, REPLY, seed), fixed = "";
  const problem = o => { // what is wrong with this reply, if anything
    const text = String(o.say || ""), fact = unsupported(text, s.facts) || guard === 2 && (tooSoon(text, s.facts) || wrongTime(text, s.facts)), job = unkept({ text, action: o.action }, history);
    return fact ? { note: `Stopped an unsupported claim: ${fact}`, fix: `${fact} is not in the FACTS. Say it again using only the FACTS. If the customer claimed it, tell them it is not correct.`, line: guard === 2 ? fallback(s.facts, history) : truth(s.facts) }
      : guard === 2 && history.some(t => t.who === "agent" && words(t.text).join(" ") === words(text).join(" ")) ? { note: "Stopped it repeating itself", fix: "You already said exactly this. Answer what they just said, in different words.", keep: true }
      : job ? { note: `Said “${job.replaceAll("_", " ")}” was done without doing it`, fix: `You said this is done, but your action was "${o.action}". If the customer has clearly asked for it, reply again with the action "${job}". If not, do not say it is done; ask them.`, line: askFirst(job) } : null;
  };
  const wrong = guard && problem(out);
  if (wrong) { // one chance to correct itself, then a fixed line
    out = await chat([...messages, { role: "assistant", content: JSON.stringify(out) }, { role: "user", content: `[Before this is spoken: ${wrong.fix}]` }], REPLY, seed);
    const still = problem(out); fixed = wrong.note; if (still && !still.keep) { out = { say: still.line, action: "none" }; fixed += " (used a fixed line)"; }
  }
  const reply = { who: "agent", text: String(out.say || "").replace(/\s+/g, " ").trim().slice(0, 600), action: ACTIONS.includes(out.action) ? out.action : "none", modelMs: Math.round(performance.now() - t0) };
  if (guard === 2) reply.text = polish(reply.text);
  if (guard === 2 && asksFirst(reply)) { reply.action = "none"; fixed = "Waited for a yes before acting"; }
  if (guard === 2 && history.at(-1)?.unclear && askFirst(reply.action)) { reply.text = askFirst(reply.action); reply.action = "none"; fixed = "Wasn't sure it heard right, so it asked before acting"; }
  if (guard === 2 && costFirst(history.at(-1)) && askFirst(reply.action)) { reply.text += " " + askFirst(reply.action); reply.action = "none"; fixed = "Answered the question about charges, and waited for a yes"; }
  if (fixed) reply.guard = fixed;
  return guard ? gate(guard === 2 ? offered(matchWords(reply, history), history) : reply, s, history) : reply;
}
const ends = a => a === "transfer_to_human" || a === "end_call";
export async function runCall(script, s, seed, guard) {
  const turns = [await agentReply(script, s, [], seed, guard)];
  for (const line of s.lines) {
    if (ends(turns.at(-1).action)) break;
    turns.push({ who: "customer", text: line });
    turns.push(await agentReply(script, s, turns, seed, guard));
  }
  // The caller's lines are fixed, so if the call would end on "shall I do it?", the customer answers yes.
  if (s.kind === "behaviour" && (s.expect || []).includes(asked(turns.at(-1)) || guard === 2 && askedOwn(turns.at(-1)))) { turns.push({ who: "customer", text: "Haan, kar dijiye." }); turns.push(await agentReply(script, s, turns, seed, guard)); }
  return turns;
}
