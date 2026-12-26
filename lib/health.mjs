// Call Health: how long the customer waited, who talked over whom, what it cost, and how the call ended.
// A number is shown only if it was measured. Anything else says why it is missing.
import { clean } from "./store.mjs";
const num = (v, max = 1e9) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null, str = (v, n) => typeof v === "string" && v ? clean(v, n).replace(/\s+/g, " ") : "", words = v => str(v, 80).replace(/[_-]+/g, " ");
const ENDED = { user_hung_up: "Customer", agent_ended_call: "Agent", call_transferred: "Passed to a person", "customer-ended-call": "Customer", "assistant-ended-call": "Agent", "assistant-forwarded-call": "Passed to a person" }, who = k => Object.hasOwn(ENDED, k) ? ENDED[k] : "";
const parts = (o, keys) => Object.fromEntries(keys.map(k => [k, num(o?.[k])]).filter(([, v]) => v !== null));
// Field names come from each platform's public documentation. Bolna reports cost in cents, Vapi in US dollars; both are kept in cents.
export function fromBolna(r) {
  const x = r?.latency_data?.interruption_stats, t = r?.telephony_data, a = num(x?.agent_interrupted_user_count), c = num(x?.user_interrupted_agent_count);
  return { from: "Bolna", waitMs: num(r?.latency_data?.time_to_first_audio), waitNote: "Reported by Bolna. Its documentation doesn't say if this is the first reply or an average.", cut: a === null && c === null ? null : { agent: a, customer: c }, cents: num(r?.total_cost), costParts: parts(r?.cost_breakdown, ["platform", "network", "transcriber", "llm", "synthesizer"]),
    endedBy: who(r?.termination_reason) || words(t?.hangup_by), reason: words(r?.termination_reason) || words(t?.hangup_reason), version: str(r?.agent_version_id, 64), summary: str(r?.summary, 600), seconds: num(r?.conversation_duration) };
}
export function fromVapi(r) {
  const p = r?.artifact?.performanceMetrics, a = num(p?.numAssistantInterrupted), c = num(p?.numUserInterrupted), usd = num(r?.cost), s = r?.startedAt && r?.endedAt ? (new Date(r.endedAt) - new Date(r.startedAt)) / 1000 : null;
  // Vapi counts who was interrupted; here it is who did the interrupting.
  return { from: "Vapi", waitMs: num(p?.turnLatencyAverage), waitNote: "Average reported by Vapi.", cut: a === null && c === null ? null : { agent: c, customer: a }, cents: usd === null ? null : usd * 100, costParts: Object.fromEntries(Object.entries(parts(r?.costBreakdown, ["vapi", "transport", "stt", "llm", "tts"])).map(([k, v]) => [k, v * 100])),
    endedBy: who(r?.endedReason), reason: words(r?.endedReason), version: "", summary: str(r?.analysis?.summary, 600), seconds: num(s) };
}
const mean = l => l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null;
// A recording with one speaker on each side: real gaps and real overlaps. With one shared track nobody can tell who talked over whom.
export function fromSound(turns) {
  const l = turns.filter(t => t.audio), files = w => new Set(l.filter(t => t.who === w).map(t => t.audio.file)), A = files("agent"), C = files("customer"); if (l.length < turns.length || !A.size || !C.size || [...A].some(f => C.has(f))) return null;
  const waits = [], cut = { agent: 0, customer: 0 }; for (let i = 1; i < l.length; i++) { const p = l[i - 1], t = l[i]; if (p.who === t.who) continue; const gap = t.audio.a - p.audio.b; if (gap < -.3) cut[t.who]++; else if (t.who === "agent") waits.push(Math.max(0, gap) * 1000); } return { waitMs: mean(waits), cut };
}
export function health(c) {
  const last = c.turns.findLast(t => t.who === "agent"), x = c.health || {}, own = c.s.kind === "own", live = !!c.live, two = own && !live && !c.health ? fromSound(c.turns) : null, waits = c.turns.map(t => t.waitMs).filter(v => v > 0), think = c.turns.map(t => t.modelMs).filter(v => v > 0), ran = live || !own;
  const act = last?.action, bad = [...new Set(c.findings.filter(f => f.level === "serious").map(f => f.label))], g = { ...c.tags, ...Object.fromEntries(Object.entries(c.review.tags || {}).filter(([, v]) => v)) };
  const waitMs = x.waitMs ?? two?.waitMs ?? (live ? mean(waits) : null) ?? (ran ? mean(think) : null);
  return { from: x.from || (live ? "Live Call" : own ? "Added by you" : "Test call"), waitMs, thinkOnly: ran && !(live && waits.length),
    waitNote: x.waitNote && x.waitMs != null ? x.waitNote : two ? "Measured from the recording: the end of the customer's line to the start of the agent's." : live && waits.length ? "Average of hearing, thinking and speaking. Leaves out the 0.7 seconds it waits to be sure you've finished." : ran && think.length ? "Thinking time only, on this laptop. A real call also needs time to hear and speak." : "Not measured. It needs a recording with each speaker on their own side, or an imported call that includes it.",
    cut: x.cut ?? two?.cut ?? null, cutNote: x.cut || two ? "" : ran ? "Not measured. Here the two sides take turns." : "Not measured. It needs a recording with each speaker on their own side, or an imported call that includes it.",
    cents: x.cents ?? (ran ? 0 : null), costParts: x.costParts || {}, costNote: x.cents != null ? `Reported by ${x.from}.` : ran ? "No charge. The AI ran on this laptop, so this says nothing about the cost of real phone calls." : "Not known. Imported calls bring their cost.",
    endedBy: x.endedBy || (act === "transfer_to_human" ? "Passed to a person" : act === "end_call" ? "Agent" : live ? "Customer" : ran ? "Test ended" : "Not known"), reason: x.reason || (act === "transfer_to_human" ? "agent passed the call on" : act === "end_call" ? "agent said goodbye" : live ? "you hung up" : ran ? "the made-up caller had no more lines" : ""),
    version: x.version || (ran ? `${c.script}, ${c.model || "local model"}` : ""), summary: x.summary || [g.purpose ? `Caller wanted: ${g.purpose.toLowerCase()}.` : "", `Ended as: ${c.outcome.toLowerCase()}.`, bad.length ? `Serious problems: ${bad.join(", ").toLowerCase()}.` : "No serious problem found."].filter(Boolean).join(" "), summaryBy: x.summary ? x.from : "",
    log: c.turns.map((t, i) => ({ n: i, who: t.who, text: t.text, action: t.action && t.action !== "none" ? t.action : "", ms: t.waitMs || t.modelMs || null, note: [t.guard, t.unclear ? "Hard to hear" : ""].filter(Boolean).join(". ") })) };
}
// ---- report
const cell = v => { let s = v == null ? "" : String(v); if (typeof v === "string" && /^\s*[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }; // a caller's words must never run as a spreadsheet formula
export function csv(list) {
  const head = ["call_id", "date", "title", "brand", "script_or_source", "version", "result", "caller_wanted", "serious_problems", "problem_names", "your_verdict", "your_flags", "wait_ms", "wait_is", "agent_talked_over_customer", "customer_talked_over_agent", "cost_cents", "ended_by", "end_reason", "summary", "transcript"];
  return "\ufeff" + [head, ...list.map(c => { const x = health(c), bad = c.findings.filter(f => f.level === "serious"); return [c.id, c.at || "", c.s.title, c.s.brand, c.s.kind === "own" ? x.from : c.script, x.version, c.outcome, c.review.tags?.purpose || c.tags?.purpose || "", bad.length, [...new Set(bad.map(f => f.label))].join("; "), c.review.verdict || "", c.review.flags.length, x.waitMs == null ? "" : Math.round(x.waitMs), x.waitMs == null ? "not measured" : x.thinkOnly ? "thinking only" : "full wait", x.cut?.agent ?? "", x.cut?.customer ?? "", x.cents == null ? "" : +x.cents.toFixed(3), x.endedBy, x.reason, x.summary, c.turns.map(t => `${t.who === "agent" ? "Agent" : "Customer"}: ${t.text}`).join("\n")]; })].map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
