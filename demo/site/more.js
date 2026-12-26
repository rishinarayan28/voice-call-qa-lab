// Two pages: talk to the agent yourself, and bring in calls from outside.
import { $, h, api, toast, refresh, openCall } from "./app.js";
const send = async (p, body, headers = {}) => { const r = await fetch("/api" + p, { method: "POST", headers: { "Content-Type": "application/octet-stream", ...headers }, body }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
const int16 = a => Int16Array.from(a, v => Math.max(-1, Math.min(1, v)) * 32767);
export const labelLater = id => api(`/calls/${id}/tag`, "POST", {}).then(() => refresh(id)).catch(() => {}); // labels appear when ready

// ---------- talk to the agent
let t = null, voice = new Audio(), ji = new Audio(), pick;
const say = m => { const e = $("#state"); if (e) { e.textContent = m; $("#oncall").dataset.mode = /speaking/.test(m) ? "agent" : /Your turn|Listening|say it again/i.test(m) ? "customer" : "wait"; } };
const bubble = (who, text, note) => { const b = h("div", { class: `bub ${who}` }, h("b", {}, who === "agent" ? "Meera" : "You"), h("p", {}, text), note ? h("small", {}, note) : null); $("#talklog").append(b); b.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
export function stopTalk() { if (!t) return; const x = t; t = null; voice.pause(); ji.pause(); x.stream?.getTracks().forEach(k => k.stop()); x.ctx?.close(); }
async function openMic(x) {
  x.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
  if (t !== x) return x.stream.getTracks().forEach(k => k.stop());
  x.ctx = new AudioContext({ sampleRate: 16000 }); await x.ctx.audioWorklet.addModule("/mic.js"); const node = new AudioWorkletNode(x.ctx, "mic"); x.ctx.createMediaStreamSource(x.stream).connect(node); x.floor = .004;
  node.port.onmessage = e => frame(x, e.data);
}
// Each piece is 0.1 seconds. Speech starts when it gets clearly louder than the room and ends after 0.7 seconds of quiet.
function frame(x, a) {
  if (t !== x) return; let s = 0; for (const v of a) s += v * v; const loud = Math.sqrt(s / a.length), m = $("#level"); if (m) m.style.width = Math.min(100, loud * 500) + "%";
  if (!x.open) { x.pre = []; return; } const bar = Math.max(.006, x.floor * 3);
  if (!x.rec) { x.floor = x.floor * .95 + Math.min(loud, .03) * .05; x.pre = [...x.pre.slice(-3), a]; x.hot = loud > bar ? (x.hot || 0) + 1 : 0; if (x.hot >= 2) { x.rec = [...x.pre]; x.quiet = 0; say("Listening…"); } return; }
  x.rec.push(a); x.quiet = loud > bar ? 0 : x.quiet + 1; if (x.quiet >= 7 || x.rec.length >= 300) finish(x);
}
function finish(x) { if (!x?.rec) return toast("I haven't heard you yet."); const all = new Float32Array(x.rec.length * 1600); x.rec.forEach((a, i) => all.set(a, i * 1600)); x.rec = null; x.hot = 0; turn(x, () => send(`/live/${x.id}/say`, int16(all).buffer)); }
async function speak(x, r) {
  x.open = false; bubble("agent", r.turn.text, r.turn.action !== "none" ? r.turn.action.replaceAll("_", " ") : ""); say("Meera is speaking…");
  const b = await (await fetch(`/api/live/${x.id}/audio/${r.n}`)).blob(), u = URL.createObjectURL(b); voice.src = u; await new Promise(ok => { voice.onended = voice.onerror = voice.onpause = ok; voice.play().catch(ok); }); URL.revokeObjectURL(u); if (t !== x) return;
  if (r.over) { say(r.turn.action === "transfer_to_human" ? "Meera passed you to a person. Saving the call…" : "Meera ended the call. Saving it…"); return end(); }
  x.pre = []; x.open = true; say(x.ctx ? "Your turn. Just speak." : "Your turn. Type what you'd say.");
}
async function turn(x, f) {
  if (!x.id || x.busy) return; x.busy = true; x.open = false; say("Meera is thinking…"); const nod = x.ctx && setTimeout(() => { if (t === x && x.busy) { if (ji.src) { ji.currentTime = 0; ji.play().catch(() => {}); } } }, 700); // a short "Ji", so the line never feels dead
  try { const r = await f(); clearTimeout(nod); if (t !== x) return; if (!r.heard) { say("I didn't catch that. Please say it again."); x.open = true; return; } bubble("customer", r.heard, [r.tone === "Calm" ? "" : `Sounds ${r.tone.toLowerCase()}`, r.want === "Not clear" ? "" : `Wants: ${r.want.toLowerCase()}`, ...r.signs.filter(s => s !== "their words"), r.unclear ? "Hard to hear" : ""].filter(Boolean).join(". ")); x.busy = false; await speak(x, r); } catch (e) { if (t !== x) return; toast(e.message); say("Something went wrong. Say it again, or type it."); x.open = true; } finally { clearTimeout(nod); x.busy = false; }
}
async function start(mic) {
  stopTalk(); const x = t = { pre: [] }; $("#talklog").replaceChildren(); $("#oncall").hidden = false; $("#begin").hidden = true; say(mic ? "Asking for your microphone…" : "Calling Meera…");
  if (mic) try { await openMic(x); } catch { if (t !== x) return; x.stream = x.ctx = null; toast("No microphone access, so type your side instead."); }
  if (t !== x) return; $("#level").parentElement.hidden = $("#donetalk").hidden = !x.ctx; say("Calling Meera…"); if (x.ctx && !ji.src) fetch("/api/live/ji").then(r => r.ok ? r.blob() : null).then(b => { if (b) ji.src = URL.createObjectURL(b); }).catch(() => {});
  try { const r = await api("/live", "POST", { scenario: pick.value }); if (t !== x) return; x.id = r.id; await speak(x, r); } catch (e) { if (t !== x) return; toast(e.message); stopTalk(); drawTalk(); }
}
async function end() { const x = t; stopTalk(); if (!x?.id) return drawTalk(); try { const { id } = await api(`/live/${x.id}/end`, "POST", {}); labelLater(id); await openCall(id); } catch (e) { toast(e.message); drawTalk(); } }
export async function drawTalk() {
  const d = await api("/live"), last = pick?.value; pick = h("select", { "aria-label": "Situation" }, ...[["behaviour", "Customers"], ["attack", "Try to trick her"]].map(([k, l]) => h("optgroup", { label: l }, ...d.scenarios.filter(s => s.kind === k).map(s => h("option", { value: s.id }, s.title))))); if (last) pick.value = last;
  const card = h("div"), draw = () => { const s = d.scenarios.find(s => s.id === pick.value); card.replaceChildren(h("h3", {}, "What Meera knows"), h("pre", {}, s.facts), h("h3", {}, "Things you could say"), h("ul", {}, ...s.lines.map(l => h("li", {}, l)))); }; pick.onchange = draw; draw();
  const box = h("input", { type: "text", maxLength: 400, placeholder: "Or type what you'd say, then press Enter", "aria-label": "Type your line", onkeydown: e => { const v = e.target.value.trim(), x = t; if (e.key === "Enter" && v && x?.open) { e.target.value = ""; x.rec = null; turn(x, () => api(`/live/${x.id}/say`, "POST", { text: v })); } } });
  $("#talk").replaceChildren(h("h2", {}, "Live Call: talk to Meera"), h("p", { class: "mu" }, `You play the customer. Speak Hindi, Hinglish or English. When you hang up, the call opens on the timeline, already checked. Your voice stays on this laptop.`), h("div", { class: "cols talkcols" },
    h("div", {}, h("div", { id: "begin", class: "row" }, pick, h("button", { class: "main", id: "startmic", disabled: !d.ready, onclick: () => start(true) }, "Start talking"), h("button", { id: "starttype", disabled: !d.ready, onclick: () => start(false) }, "Type instead"), d.ready ? null : h("span", { class: "bad" }, "Open Ollama first.")),
      h("div", { id: "oncall", hidden: true }, h("div", { class: "row" }, h("b", { id: "state", role: "status" }), h("span", { class: "grow" }), h("button", { id: "donetalk", onclick: () => finish(t) }, "I'm done speaking"), h("button", { class: "flagbtn", id: "hangup", onclick: end }, "Hang up and review")), h("div", { class: "lvl" }, h("i", { id: "level" })), h("div", { id: "talklog", class: "talklog" }), box)), card));
}

// ---------- add calls
let draft = null;
export async function drawAdd() {
  if (draft) return drawDraft(); const { platforms } = await api("/platforms");
  const ta = h("textarea", { id: "paste", rows: 9, maxLength: 60000, placeholder: "Agent: Namaste, main Meera bol rahi hoon…\nCustomer: Mera order kab aayega?", "aria-label": "Transcript" }), file = h("input", { type: "file", id: "file", accept: "audio/*", "aria-label": "Recording", onchange: () => file.files[0] && listen(file.files[0]) });
  $("#add").replaceChildren(h("h2", {}, "Call Import: add your own calls"), h("p", { class: "mu" }, "Everything you add stays on this laptop. Check that you're allowed to use a real customer's call before you add it."),
    h("div", { class: "cols" }, h("div", {}, h("h3", {}, "Paste a transcript"), ta, h("div", { class: "row" }, h("button", { class: "main", id: "readit", onclick: async () => { try { draft = { ...await api("/own/read", "POST", { text: ta.value }) }; drawDraft(); } catch (e) { toast(e.message); } } }, "Read it"))),
      h("div", {}, h("h3", {}, "Upload a recording"), h("p", { class: "mu" }, "Up to 10 minutes, MP3, WAV or M4A. Speech is turned into text here on the laptop."), file, h("p", { id: "hearing", role: "status" }))),
    h("h3", {}, "Import from a voice platform"), ...platforms.map(p => { const agent = h("input", { type: "text", maxLength: 64, placeholder: "Agent ID", "aria-label": `${p.name} agent ID` }), out = h("div"); return h("div", { class: "test" }, h("div", {}, h("b", {}, p.name), h("p", { class: "mu" }, p.ready ? "Key found. This only reads calls, it never makes them." : `Not connected. Copy .env.example to .env, add your ${p.name} key and restart.`), p.ready && p.needsAgent ? agent : null, out), h("button", { disabled: !p.ready, onclick: async () => { try { const { calls } = await api(`/platforms/${p.id}/list`, "POST", { agent: agent.value }); out.replaceChildren(...(calls.length ? calls.map(c => h("div", { class: "row" }, `${new Date(c.at).toLocaleString()}, ${c.seconds} seconds`, h("button", { onclick: async () => { try { const { id } = await api(`/platforms/${p.id}/import`, "POST", { id: c.id }); labelLater(id); openCall(id); } catch (e) { toast(e.message); } } }, "Import"))) : [h("p", { class: "mu" }, "No finished calls found.")])); } catch (e) { toast(e.message); } } }, "Show recent calls")); }));
}
async function listen(f) {
  const s = m => $("#hearing") && ($("#hearing").textContent = m);
  try { if (f.size > 60e6) throw new Error("That file is over 60 MB."); s("Opening the recording…"); const ctx = new OfflineAudioContext(1, 1, 16000); let b; try { b = await ctx.decodeAudioData(await f.arrayBuffer()); } catch { throw new Error("This browser can't open that file. Try MP3 or WAV."); }
    if (b.duration > 600) throw new Error("Recordings can be up to 10 minutes long."); const ch = [...Array(b.numberOfChannels).keys()].slice(0, 2).map(i => b.getChannelData(i)); let d = 0, a = 0; if (ch[1]) for (let i = 0; i < b.length; i += 7) { d += Math.abs(ch[0][i] - ch[1][i]); a += Math.abs(ch[0][i]) + Math.abs(ch[1][i]); }
    const two = ch[1] && d > a * .3; // a different voice on each side, not one sound copied to both
    const mono = ch[1] && !two ? ch[0].map((v, i) => (v + ch[1][i]) / 2) : ch[0], x = new Int16Array(b.length * (two ? 2 : 1)); x.set(int16(mono)); if (two) x.set(int16(ch[1]), b.length);
    s("Turning speech into text. A long call can take a few minutes…"); draft = { ...await send("/own/listen", x.buffer, { "X-Channels": two ? "2" : "1" }), title: f.name.replace(/\.\w+$/, "") }; if (!$("#add").hidden) drawDraft();
  } catch (e) { toast(e.message); s(""); }
}
function drawDraft() {
  const title = h("input", { type: "text", id: "owntitle", maxLength: 80, value: draft.title || "", placeholder: "Name this call", "aria-label": "Call name" }), facts = h("textarea", { id: "ownfacts", rows: 5, maxLength: 3000, value: draft.facts || "", placeholder: "Order Rs 899, cash on delivery. Arrives Saturday. Only offer: 5% off for paying online.", "aria-label": "What was true" }), keep = () => { draft.title = title.value; draft.facts = facts.value; };
  const row = l => { const who = h("button", { class: `who2 ${l.who}`, title: "Switch speaker", onclick: () => { l.who = l.who === "agent" ? "customer" : "agent"; keep(); drawDraft(); } }, l.who === "agent" ? "Agent" : "Customer"); return h("div", { class: "drow" }, who, h("input", { type: "text", maxLength: 600, value: l.text, "aria-label": "Line", onchange: e => l.text = e.target.value }), l.who === "agent" ? h("label", { class: "mu" }, h("input", { type: "checkbox", checked: !!l.transfer, onchange: e => l.transfer = e.target.checked }), " transferred here") : h("span")); };
  $("#add").replaceChildren(h("h2", {}, "Check the lines"), h("p", { class: "mu" }, draft.guessed ? "The recording has one track, so who said what is a guess. Click a speaker to switch them, and fix any words it misheard." : "Click a speaker to switch them, and fix any wrong words."), h("div", { class: "row" }, h("button", { onclick: () => { for (const l of draft.lines) l.who = l.who === "agent" ? "customer" : "agent"; keep(); drawDraft(); } }, "Swap all speakers")), h("div", { class: "drows" }, ...draft.lines.map(row)),
    h("h3", {}, "Call name"), title, h("h3", {}, "What was true (optional)"), h("p", { class: "mu" }, "Prices, dates and offers the agent should have used. With this, the checks can also catch wrong numbers and promises."), facts,
    h("div", { class: "row" }, h("button", { class: "main", id: "saveown", onclick: async () => { keep(); try { const { id } = await api("/own", "POST", draft); draft = null; labelLater(id); await openCall(id); } catch (e) { toast(e.message); } } }, "Save and review"), h("button", { onclick: () => { draft = null; drawAdd(); } }, "Discard")));
}
