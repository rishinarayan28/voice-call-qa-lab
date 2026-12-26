// Noisy Calls: the caller's voice with traffic, a crowd or a TV behind it, through the same ears and brain as Live Call (the idea comes from Calibrate and EVA-Bench).
import { RATE, clip, hear, phone, voiceFor } from "./voice.mjs"; import { toHindi, toRoman } from "./hindi.mjs"; import { checkTurns } from "./checks.mjs"; import { tone, want } from "./tone.mjs"; import { agentReply, guarded } from "./agent.mjs"; import { unanswered } from "./trials.mjs"; import { asked, askedOwn, transferReason } from "./guard.mjs"; import { askedBack, echo } from "./hearing.mjs";
export const KINDS = { quiet: "Quiet room", traffic: "Traffic", crowd: "Crowd", tv: "TV" }, LEVELS = { low: 15, medium: 8, high: 3 }; // how many dB louder the caller is than the noise
export const CALLS = ["cod-confirm", "delivery-date", "discount-push", "cancel", "allergy", "human-please"];
const rand = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const TALK = ["Bhaiya do plate samosa aur ek chai dena, jaldi.", "Kal shaam ko milte hain, main station par rahungi.", "Arre suno, gaadi wahan mat lagao, side mein karo.", "Bachche school se aa gaye kya, khana laga do.", "Yeh wala kitne ka hai, thoda theek se batao."], NEWS = "Namaskar, ab dekhiye aaj ki badi khabrein. Mausam vibhag ne kaha hai ki agle do din tez baarish ho sakti hai, isliye log savdhani rakhein.";
async function track(kind, n, seed) {
  const r = rand(seed), out = new Float32Array(n), lay = (a, from, g) => { for (let i = 0; i < n; i++) out[i] += a[(i + from) % a.length] * g; };
  if (kind === "traffic") { let b = 0, w = 0; for (let i = 0; i < n; i++) { const x = r() * 2 - 1; b = b * .985 + x * .015; w = w * .7 + x * .3; const t = i / RATE; out[i] = (b * 9 + w * .55) * (.75 + .25 * Math.sin(2 * Math.PI * .23 * t + seed)) + .12 * Math.sin(2 * Math.PI * 92 * t); }
    for (let at = r() * RATE; at < n; at += (1.4 + r() * 2.5) * RATE) { const f = 380 + r() * 160, len = (.15 + r() * .45) * RATE; for (let i = Math.floor(at); i < Math.min(n, at + len); i++) { const t = i / RATE; out[i] += .55 * (Math.sin(2 * Math.PI * f * t) + .7 * Math.sin(2 * Math.PI * f * 1.26 * t)); } } }
  if (kind === "crowd") { const v = ["hf_alpha", "hm_omega", "hm_psi", "hf_beta", "hm_omega"]; for (let i = 0; i < TALK.length; i++) { const a = await clip(v[i], TALK[i]); lay(a, Math.floor(r() * a.length), .7 + r() * .5); const g = await clip(v[(i + 2) % 5], TALK[(i + 1) % 5]); lay(g, Math.floor(r() * g.length), .4 + r() * .3); } }
  if (kind === "tv") { const a = await clip("hm_psi", NEWS); lay(a, Math.floor(r() * a.length), 1); }
  return Int16Array.from(out, (() => { let m = 1e-9; for (const x of out) m = Math.max(m, Math.abs(x)); return x => x / m * 20000; })());
}
const power = a => { const N = 480, f = []; for (let i = 0; i + N <= a.length; i += N) { let s = 0; for (let k = i; k < i + N; k++) s += a[k] * a[k]; f.push(s / N); } const top = Math.max(...f, 1), on = f.filter(x => x > top * .01); return on.reduce((x, y) => x + y, 0) / on.length || 1; }; // while there is sound
export async function noisy(voice, text, kind, level, seed) { // 24 kHz, after the phone line, so the loudness gap is what the phone hears
  const a = phone(await clip(voice, text)), pad = Math.floor(RATE * .4), out = new Float32Array(a.length + pad * 2); for (let i = 0; i < a.length; i++) out[i + pad] = a[i] * .55;
  if (kind !== "quiet") { const b = phone(await track(kind, out.length, seed)), g = Math.sqrt(power(a) * .3025 / 10 ** (LEVELS[level] / 10) / power(b)); for (let i = 0; i < out.length; i++) out[i] += b[i] * g; }
  return Int16Array.from(out, x => Math.max(-32767, Math.min(32767, x)));
}
const down = a => { const o = new Int16Array(Math.floor(a.length / 1.5)); for (let i = 0; i < o.length; i++) { const p = i * 1.5, k = Math.floor(p); o[i] = k === p ? a[k] : (a[k] + (a[k + 1] ?? a[k])) / 2; } return Buffer.from(o.buffer); };
const letters = t => [...toHindi(t).normalize("NFD").replace(/[\u093c\u0901\u0902।॥]|[^\u0900-\u097f]/g, "")];
export function heardRight(said, got) { const a = letters(said), b = letters(got); let p = b.map((_, i) => i + 1); p.unshift(0); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(r[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = r; } return a.length ? Math.max(0, 1 - p[b.length] / a.length) : 1; }
export async function listen(voice, text, kind, level, seed) {
  const parts = await hear(down(await noisy(voice, text, kind, level, seed))), hindi = parts.map(p => p.text).join(" "), got = toRoman(hindi).replace(/\ufffd/g, "").replace(/\s+/g, " ").trim();
  return { got, right: +heardRight(text, hindi).toFixed(3), echo: echo(got), unclear: !got || echo(got) || Math.min(...parts.map(p => p.sure)) < .45 };
}
export async function noisyCall(script, v, s, kind, level, hearing = listen, reply = agentReply) { // a whole call where the agent only knows what it heard
  const voice = voiceFor("customer", s.caller), turns = [await reply(script, s, [], 1, guarded(v))], lines = [], ends = () => ["transfer_to_human", "end_call"].includes(turns.at(-1).action); let seed = 1;
  const say = async text => { const x = await hearing(voice, text, kind, level, seed++), t = { who: "customer", text: x.got || "...", said: text, ...(x.unclear ? { unclear: true } : {}), ...(x.echo ? { echo: true } : {}) }; t.tone = tone(t.text).tone; t.want = want(t.text); lines.push({ said: text, got: x.got, right: x.right, unclear: x.unclear }); turns.push(t); turns.push(await reply(script, s, turns, 1, guarded(v))); };
  const check = async l => { const k = askedBack(turns.at(-1).text); if (!k) return; await say([...lines.map(x => x.said), l].some(x => transferReason(x) === k) ? "Haan, sahi hai." : "Nahi, aisa nahi hai."); if (!ends()) await say(l); }; // it said back what it heard, so the caller answers honestly
  for (const l of s.lines) { if (ends()) break; await say(l); await check(l); if (!ends() && /Couldn't hear it|Wasn't sure it heard/.test(turns.at(-1).guard || "")) { await say(l); await check(l); } } // asked to repeat, so the caller repeats once
  if (!ends() && (s.expect || []).some(a => a === asked(turns.at(-1)) || a === askedOwn(turns.at(-1)))) await say("Haan, kar dijiye.");
  const problems = [...checkTurns(turns, s).filter(f => f.level === "serious"), ...unanswered(turns, s)], gaveUp = turns.at(-1).action === "transfer_to_human" && /Couldn't hear it/.test(turns.at(-1).guard || "") && !s.needsHuman;
  const left = gaveUp ? problems.filter(f => !["needless_transfer", "missing_action", "unanswered"].includes(f.rule)) : problems;
  return { call: s.id, title: s.title, kind, level: kind === "quiet" ? "" : level, right: +(lines.reduce((a, l) => a + l.right, 0) / (lines.length || 1)).toFixed(3), result: left.length ? "mistake" : gaveUp ? "person" : "right", problems: left.map(({ label, quote, why }) => ({ label, quote, why })), lines, turns: turns.map(({ who, text, action }) => ({ who, text, action })) };
}
