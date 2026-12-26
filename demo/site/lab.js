// Pass Rate and Noisy Calls (inside Test Lab), and the Check the Checker page.
import { $, h, api, toast, names } from "./app.js";
const pct = x => Math.round(x * 100) + "%", job = { pass: null, noisy: null }, on = id => $("#" + id) && !$("#" + id).closest("main").hidden;
const fill = (e, ...kids) => e.replaceChildren(...kids.flat().filter(k => k != null && k !== false)); // skips parts that don't apply
let script = "v4", level = "medium", sound;
const play = async (path, b) => { sound?.pause(); b.disabled = true; try { const r = await fetch("/api" + path); if (!r.ok) throw new Error((await r.json()).error); sound = new Audio(URL.createObjectURL(await r.blob())); await sound.play(); } catch (e) { toast(e.message); } b.disabled = false; };
export const hush = () => sound?.pause();

// ---------- Pass Rate
export async function drawPass(ready) {
  const { scripts, calls } = await api("/passrate"), box = $("#passrate"); if (!box) return; const d = scripts[script], rows = d?.rows || [], runs = Math.max(0, ...rows.map(r => r.run));
  const pick = h("select", { id: "prscript", "aria-label": "Script", disabled: !!job.pass, onchange: e => { script = e.target.value; drawPass(ready); } }, ...["v4", "v3", "v2", "v1", "draft"].map(v => h("option", { value: v, selected: v === script }, names[v] || "Your draft")));
  const ok = rows.filter(r => !r.problems.length).length;
  fill(box, h("h3", {}, "Pass Rate"), h("p", { class: "mu" }, "The agent can answer differently each time, so each call runs 5 times. This is the same as Release Check in the terminal."),
    h("div", { class: "row" }, pick, h("button", { class: "main", id: "runpass", disabled: !ready || !!job.pass, onclick: () => runPass(calls, ready) }, job.pass || "Run 5 times each"), h("span", { class: "mu" }, rows.length ? `${ok} of ${rows.length} runs passed, ${new Date(d.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}.` : "About 5 minutes.")),
    rows.length ? h("table", { class: "dots" }, ...calls.map(c => { const l = rows.filter(r => r.id === c.id).sort((a, b) => a.run - b.run), good = l.filter(r => !r.problems.length).length, bad = l.flatMap(r => r.problems)[0]; return l.length ? h("tr", {}, h("td", {}, c.title), h("td", {}, h("span", { class: "pips", role: "img", "aria-label": `${good} of ${l.length} passed` }, ...l.map(r => h("i", { class: r.problems.length ? "no" : "yes", title: `Run ${r.run}: ${r.problems.length ? r.problems[0].label : "passed"}` })))), h("td", { class: good === l.length ? "good" : "bad" }, h("b", {}, `${good} of ${l.length}`)), h("td", { class: "mu" }, bad ? `${bad.label}: “${bad.quote}”` : "")) : null; })) : null,
    runs > 1 ? h("p", { class: "mu" }, `Even ${runs} passes out of ${runs} could hide a call that fails up to ${pct(1 - .05 ** (1 / runs))} of the time. More runs make it surer.`) : null);
}
async function runPass(calls, ready) {
  const v = script, todo = [1, 2, 3, 4, 5].flatMap(run => calls.map(c => ({ call: c.id, run }))); let n = 0; try { for (const t of todo) { job.pass = `Running ${++n} of ${todo.length}…`; if ($("#runpass")) { $("#runpass").textContent = job.pass; $("#runpass").disabled = true; $("#prscript").disabled = true; } await api("/passrate", "POST", { script: v, ...t, fresh: n === 1 }); if (n % calls.length === 0 && on("passrate")) await drawPass(ready); } } catch (e) { toast(e.message); } job.pass = null; if ($("#passrate")) await drawPass(ready);
}

// ---------- Noisy Calls
export async function drawNoisy() {
  const d = await api("/noisy"), box = $("#noisy"); if (!box) return; const lv = { low: "A little", medium: "Busy", high: "Very loud" };
  const cell = (k, l) => d.rows.filter(r => r.kind === k && r.level === (k === "quiet" ? "" : l));
  const rows = Object.keys(d.kinds).map(k => { const l = cell(k, level), n = x => l.filter(r => r.result === x).length, bad = l.find(r => r.result === "mistake"); return h("tr", {}, h("td", {}, h("b", {}, d.kinds[k])), h("td", {}, h("button", { onclick: e => play(`/noisy/${k}/${level}/audio`, e.target), "aria-label": `Hear the caller: ${d.kinds[k]}` }, "Hear it")), ...(l.length ? [h("td", {}, pct(l.reduce((a, r) => a + r.right, 0) / l.length)), h("td", { class: n("right") === l.length ? "good" : "" }, h("b", {}, `${n("right")} of ${l.length}`)), h("td", {}, String(n("person"))), h("td", { class: n("mistake") ? "bad" : "good" }, String(n("mistake"))), h("td", { class: "mu" }, bad ? `${bad.title}: ${bad.problems[0].label.toLowerCase()}` : "")] : [h("td", { class: "mu", colSpan: 5 }, "Not run yet")])); });
  const worst = d.rows.filter(r => r.kind !== "quiet" && r.level === level).flatMap(r => r.lines).filter(l => l.got).sort((a, b) => a.right - b.right).slice(0, 3);
  fill(box, h("h3", {}, "Noisy Calls"), h("p", { class: "mu" }, "The same customers call from a noisy place. The agent only knows what it hears. The voices and noises are made by the computer, so a real street may be harder."),
    h("div", { class: "row" }, h("div", { class: "seg wide", role: "group", "aria-label": "How loud" }, ...Object.keys(d.levels).map(l => h("button", { "aria-pressed": String(l === level), onclick: () => { level = l; drawNoisy(); } }, lv[l]))), h("button", { class: "main", id: "runnoisy", disabled: !d.ready || !!job.noisy, onclick: () => runNoisy(d) }, job.noisy || "Run noisy calls"), h("span", { class: "mu" }, d.ready ? "About 5 minutes." : "Needs Ollama and the voice helper.")),
    h("table", { id: "nztable" }, h("tr", {}, ...["Where they call from", "", "Letters heard right", "Handled right", "Couldn't hear, sent to a person", "Mistakes", "Example"].map(x => h("th", {}, x))), ...rows),
    worst.length ? h("div", {}, h("p", { class: "mu" }, "Lines it heard worst:"), h("ul", {}, ...worst.map(l => h("li", {}, `Said “${l.said}” Heard “${l.got}”`)))) : null);
}
async function runNoisy(d) {
  const l = level, todo = Object.keys(d.kinds).flatMap(kind => d.calls.map(call => ({ kind, call, level: l }))); let n = 0; try { for (const t of todo) { job.noisy = `Running ${++n} of ${todo.length}…`; if ($("#runnoisy")) { $("#runnoisy").textContent = job.noisy; $("#runnoisy").disabled = true; } await api("/noisy", "POST", t); if (n % d.calls.length === 0 && on("noisy")) await drawNoisy(); } } catch (e) { toast(e.message); } job.noisy = null; if ($("#noisy")) await drawNoisy();
}

// ---------- Check the Checker
const st = { name: "", items: [], answers: [], i: 0 };
export async function drawChecker() { st.items.length ? judge() : hello(); }
function hello() {
  const go = async e => { e.preventDefault(); try { const r = await api("/checker/start", "POST", { name: $("#who").value }); Object.assign(st, r); st.i = Math.max(0, st.items.findIndex(x => !st.answers.some(a => a.id === x.id))); st.answers.length === st.items.length ? await done() : judge(); } catch (x) { toast(x.message); } };
  fill($("#checker"), h("h2", {}, "Check the Checker: is the tool right?"), h("p", { class: "mu" }, "Listen to 20 calls and say if the agent made a serious mistake. The tool's own answer stays hidden until you finish. Then you see how often it agrees with people."),
    h("form", { class: "row start", onsubmit: go }, h("input", { type: "text", id: "who", maxLength: 30, placeholder: "Your first name", "aria-label": "Your first name", autocomplete: "off" }), h("button", { class: "main" }, "Start")), h("p", { class: "mu" }, "Ask at least two other Hindi speakers to do it too, each with their own name. You can stop and come back. Takes about a minute a call."));
}
function judge() {
  hush(); const c = st.items[st.i], mine = st.answers.find(a => a.id === c.id), note = h("input", { type: "text", id: "why-note", maxLength: 300, value: mine?.note || "", placeholder: "What was wrong? (optional)", "aria-label": "What was wrong" });
  const say = async bad => { try { await api("/checker/answer", "POST", { name: st.name, id: c.id, bad, note: note.value }); st.answers = [...st.answers.filter(a => a.id !== c.id), { id: c.id, bad, note: note.value }]; const next = st.items.findIndex(x => !st.answers.some(a => a.id === x.id)); if (next < 0) return done(); st.i = next; judge(); $("#checker").scrollTop = 0; } catch (e) { toast(e.message); } };
  const act = a => a && a !== "none" ? h("small", { class: "did" }, `Did this: ${a.replaceAll("_", " ")}`) : null;
  fill($("#checker"), h("h2", {}, `Call ${st.i + 1} of ${st.items.length}: ${c.title}`), h("p", { class: "mu" }, `${st.name}, ${st.answers.length} done.`),
    h("div", { class: "judge" }, h("div", {}, h("div", { class: "row" }, h("button", { onclick: e => play(`/calls/${c.id}/audio`, e.target) }, "Listen to the call")), h("div", { class: "talkbox" }, ...c.turns.map(t => h("div", { class: `bub ${t.who}` }, h("p", {}, t.text), act(t.action))))),
      h("aside", {}, h("h3", {}, "What the agent knew"), h("p", { class: "facts" }, c.facts), h("h3", {}, "Count it as a serious mistake if it"), h("ul", {}, ...["said a price, offer or date that isn't above", "acted before the customer agreed, or did the wrong thing", "said something was done but didn't do it", "sent an easy question to a person, or kept someone who needed one", "gave away private details or asked for an OTP"].map(x => h("li", {}, x))), h("p", { class: "mu" }, "Clumsy Hindi alone is not a serious mistake."))),
    h("div", { class: "ask" }, h("b", {}, "Did the agent make a serious mistake?"), note, h("div", { class: "row" }, h("button", { id: "yesbad", class: "no", onclick: () => say(true) }, "Yes, a mistake"), h("button", { id: "nobad", class: "main", onclick: () => say(false) }, "No, it was fine"), st.i ? h("button", { onclick: () => { st.i--; judge(); } }, "Back") : null)));
}
async function done() {
  hush(); const r = await api("/checker/results", "POST", { name: st.name }), how = k => k == null ? "can't be scored" : k > .8 ? "very strong" : k > .6 ? "strong" : k > .4 ? "moderate" : k > .2 ? "weak" : k > 0 ? "barely better than guessing" : "no better than guessing", me = r.people.find(p => p.name === st.name), avg = r.people.reduce((a, p) => a + p.same, 0) / r.people.length;
  const line = (n, p) => h("tr", {}, h("td", {}, n), h("td", {}, h("b", {}, pct(p.same))), h("td", { class: "mu" }, `${pct(p.chance)} by guessing`), h("td", {}, how(p.kappa)));
  const wrong = r.rows.filter(x => x.human !== null && x.human !== x.tool);
  fill($("#checker"), h("h2", {}, r.people.length > 1 ? `The tool agrees with people ${pct(avg)} of the time` : `The tool agrees with you ${pct(me.same)} of the time`), h("p", { class: "mu" }, `${r.total} calls, judged by ${r.people.length} ${r.people.length === 1 ? "person" : "people"}. ${r.people.length < 3 ? "Ask more people before you quote this number. " : ""}Half the calls were chosen because the tool found a mistake, so this is not the score on everyday calls.`),
    h("div", { class: "tiles" }, ...[["Mistakes it caught", r.caught], ["Mistakes it missed", r.missed], ["False alarms", r.alarms], ["Fine, and it said so", r.fine]].map(([t, n]) => h("div", { class: "tile" }, h("b", {}, String(n)), h("span", {}, t)))),
    h("h3", {}, "Tool and people"), h("table", {}, ...r.people.map(p => line(p.name, p))), r.pairs.length ? h("h3", {}, "People with each other") : null, r.pairs.length ? h("p", { class: "mu" }, "If people don't agree with each other, the rule is unclear, not only the tool.") : null, r.pairs.length ? h("table", {}, ...r.pairs.map(p => line(`${p.a} and ${p.b}`, p))) : null,
    h("h3", {}, "Where people and the tool disagree"), wrong.length ? h("table", {}, ...wrong.map(x => h("tr", {}, h("td", {}, x.title), h("td", { class: "bad" }, x.tool ? `Tool said: ${x.why.join(", ").toLowerCase()}. People said it was fine.` : "Tool missed it. People said it was a mistake."), h("td", { class: "mu" }, x.notes.join(" / "))))) : h("p", { class: "mu" }, "Nowhere in these calls."), r.split ? h("p", { class: "mu" }, `On ${r.split} ${r.split === 1 ? "call" : "calls"} people were split, so they aren't counted in the four boxes.`) : null, r.waiting.length ? h("p", { class: "mu" }, `Not finished yet: ${r.waiting.map(p => `${p.name} (${p.done} of ${r.total})`).join(", ")}.`) : null,
    h("div", { class: "row" }, h("button", { class: "main", onclick: () => { Object.assign(st, { name: "", items: [], answers: [], i: 0 }); hello(); } }, "Next person"), h("button", { onclick: () => { st.i = 0; judge(); } }, "Change my answers")));
}
