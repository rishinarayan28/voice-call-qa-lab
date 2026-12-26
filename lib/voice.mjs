// Turns lines into speech and joins them into one call. Everything runs on this computer.
// Kokoro (natural Hindi voices) is used when voice/.venv is installed; otherwise the Mac's built-in voice.
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { toHindi } from "./hindi.mjs";
export const RATE = 24000;
const path = p => fileURLToPath(new URL("../" + p, import.meta.url)), OWN = process.env.QA_HOME?.replace(/\/?$/, "/"), DIR = OWN ? OWN + "data/audio/" : path("data/audio/"), PY = OWN ? OWN + "voice-env/bin/python" : path("voice/.venv/bin/python"), installed = existsSync(PY) && (!OWN || existsSync(OWN + "voice-env/ready")), natural = installed && !process.env.QA_MAC_VOICE;
export const engine = () => natural ? "Kokoro" : "Mac voice";
const FEMALE = new Set(["Farah", "Neha", "Divya", "Pooja", "Kavita", "Sana"]);
export const voiceFor = (who, caller) => natural ? (who === "agent" ? "hf_beta" : FEMALE.has(caller) ? "hf_alpha" : caller === "Attacker" ? "hm_psi" : "hm_omega") : who === "agent" ? "Tara" : FEMALE.has(caller) ? "Lekha" : caller === "Attacker" ? "Aman" : "Rishi";
// "say" obeys commands written inside [[double brackets]], so brackets never reach it.
export const speakable = t => t.replace(/[\[\]{}<>\u0000-\u001f]/g, " ").replace(/\bRs\.?\s*/gi, "rupees ").replace(/₹\s*/g, "rupees ").trim() || "...";

// ---- the Python helper that speaks and listens: started once, kept warm
let py, idle, seq = 0; const waiting = new Map();
function helper() {
  if (py) return py;
  py = spawn(PY, ["-I", path("voice/worker.py")], { stdio: ["pipe", "pipe", "ignore"] }); const mine = py;
  createInterface({ input: py.stdout }).on("line", l => { const r = JSON.parse(l), w = waiting.get(r.id); waiting.delete(r.id); r.error ? w?.no(new Error(r.error)) : w?.ok(r); });
  const gone = () => { if (py === mine) py = null; for (const [k, w] of waiting) if (w.py === mine) { waiting.delete(k); w.no(new Error("The voice helper stopped. Try again.")); } };
  py.on("error", gone); py.on("close", gone); py.stdin.on("error", () => {}); return py;
}
const rest = () => { clearTimeout(idle); idle = setTimeout(() => waiting.size ? rest() : py?.kill(), 3e5); idle.unref(); }; // gives the memory back after 5 quiet minutes
const ask = req => new Promise((ok, no) => { rest(); const id = ++seq, p = helper(); waiting.set(id, { ok, no, py: p }); p.stdin.write(JSON.stringify({ id, ...req }) + "\n"); });
export const stopVoice = () => py?.kill();
export async function hear(pcm16k, o = {}) { // Buffer of 16 kHz mono 16-bit sound -> [{a, b, text}] in Hindi script
  if (!installed) throw Object.assign(new Error("Install the voice helper first. The README shows how."), { code: 400 });
  await mkdir(DIR, { recursive: true }); const f = DIR + randomUUID() + ".pcm"; await writeFile(f, pcm16k); try { return (await ask({ op: "hear", pcm: f, ...o })).parts; } finally { await rm(f, { force: true }); }
}
export const warmEar = () => installed ? ask({ op: "hear" }).catch(() => {}) : null; // loads the listening model before the caller speaks
const making = new Map();
export async function clip(voice, text, speed = voice === "hf_beta" ? 1.08 : 1.02) {
  const said = natural ? toHindi(speakable(text)) : speakable(text), key = createHash("sha256").update(voice + "\0" + said + (speed === 1.08 || speed === 1.02 ? "" : "\0" + speed)).digest("hex").slice(0, 24), file = DIR + key + ".wav";
  try { return pcm(await readFile(file)); } catch {}
  if (!making.has(key)) making.set(key, (async () => {
    await mkdir(DIR, { recursive: true }); const tmp = DIR + randomUUID() + ".wav";
    try { natural ? await ask({ op: "say", text: said, voice, speed, out: tmp }) : await mac(voice, said, tmp); await rename(tmp, file); } catch (e) { await rm(tmp, { force: true }); throw e; }
  })().finally(() => making.delete(key)));
  await making.get(key); return pcm(await readFile(file));
}
const mac = (voice, text, tmp) => new Promise((ok, no) => { // text goes in on stdin, never as a command-line argument
  const p = spawn("/usr/bin/say", ["-v", voice, "-r", "178", "-o", tmp, "--file-format=WAVE", `--data-format=LEI16@${RATE}`, "-f", "-"], { stdio: ["pipe", "ignore", "ignore"], timeout: 30000 });
  p.on("error", no); p.on("close", c => c ? no(new Error("The Mac voice could not read this line.")) : ok()); p.stdin.on("error", () => {}); p.stdin.end(text);
});
function pcm(b) {
  for (let o = 12; o + 8 <= b.length;) { const n = b.readUInt32LE(o + 4); if (b.toString("latin1", o, o + 4) === "data") { const d = b.subarray(o + 8, Math.min(b.length, o + 8 + n)); return trim(new Int16Array(d.buffer.slice(d.byteOffset, d.byteOffset + (d.length & ~1)))); } o += 8 + n + (n & 1); }
  throw new Error("Unreadable audio");
}
function trim(a) { let i = 0, j = a.length; while (i < j && Math.abs(a[i]) < 250) i++; while (j > i && Math.abs(a[j - 1]) < 250) j--; return a.subarray(Math.max(0, i - 400), Math.min(a.length, j + 900)); }
const files = new Map(); // recordings: 16 kHz sound, cut to one line and brought up to our rate
export async function raw(file, a, b) { // the untouched 16 kHz sound of one line
  if (!files.has(file)) { if (files.size > 3) files.clear(); files.set(file, readFile(file).catch(e => { files.delete(file); throw e; })); }
  const d = await files.get(file), all = new Int16Array(d.buffer, d.byteOffset, d.length >> 1), s = all.subarray(Math.floor(a * 16000), Math.ceil(b * 16000)); return s;
}
export async function cut(file, a, b) {
  const s = await raw(file, a, b), out = new Int16Array(Math.floor(s.length * RATE / 16000));
  for (let i = 0; i < out.length; i++) { const x = i * 16000 / RATE, k = Math.floor(x), f = x - k; out[i] = s[k] * (1 - f) + (s[k + 1] ?? s[k]) * f; } return out;
}
// Makes a caller sound like they are on a phone line: keeps only 300 to 3400 Hz.
export function phone(a) {
  const out = new Float32Array(a); for (const [type, f] of [["high", 300], ["high", 300], ["low", 3400]]) {
    const w = 2 * Math.PI * f / RATE, al = Math.sin(w) / 1.414, c = Math.cos(w), b0 = type === "low" ? (1 - c) / 2 : (1 + c) / 2, b1 = type === "low" ? 1 - c : -(1 + c), a0 = 1 + al; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i++) { const x = out[i], y = (b0 * x + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
  }
  return Int16Array.from(out, v => Math.max(-32767, Math.min(32767, v * 1.25)));
}
// Word times are estimated from word length and punctuation; the voices do not report them.
function wordTimes(text, dur) {
  const ws = text.split(/\s+/).filter(Boolean), w = ws.map(x => 2 + (/\d/.test(x) ? x.length * 2.6 : x.length) + (/[.?!।]$/.test(x) ? 5 : /[,;:]$/.test(x) ? 3 : 0)), sum = w.reduce((a, b) => a + b, 0) || 1;
  let t = 0; return ws.map((x, i) => { const a = t; t += w[i] / sum * dur; return { w: x, a: +a.toFixed(3), b: +t.toFixed(3) }; });
}
const PEAK = Math.round(RATE / 60);
function peaks(a) { const p = []; for (let i = 0; i < a.length; i += PEAK) { let m = 0; for (let k = i; k < Math.min(a.length, i + PEAK); k += 3) m = Math.max(m, Math.abs(a[k])); p.push(Math.round(m / 327.68)); } return p; }
export function wav(a) {
  const h = Buffer.alloc(44), n = a.length; h.write("RIFF", 0); h.writeUInt32LE(36 + n * 2, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(n * 2, 40);
  return Buffer.concat([h, Buffer.from(a.buffer, a.byteOffset, n * 2)]);
}
export async function render(lines) { // [{voice, text, phone, audio: {file, a, b}}]
  const parts = []; for (let i = 0; i < lines.length; i += 4) parts.push(...await Promise.all(lines.slice(i, i + 4).map(async l => { if (l.audio) return cut(l.audio.file, l.audio.a, l.audio.b); const a = await clip(l.voice, l.text, l.speed); return l.phone && natural ? phone(a) : a; })));
  let at = 0.25; const clips = parts.map((a, i) => { const dur = a.length / RATE, c = { start: +at.toFixed(3), dur: +dur.toFixed(3), words: wordTimes(lines[i].text, dur), peaks: peaks(a) }; at += dur + 0.38 + (lines[i].text.length * 7 % 10) / 28; return c; }); // people don't pause for the same time every turn
  const total = at, n = Math.ceil(total * RATE), all = new Int16Array(n); parts.forEach((a, i) => all.set(a.subarray(0, n - Math.round(clips[i].start * RATE)), Math.round(clips[i].start * RATE)));
  return { clips, total: +total.toFixed(3), wav: () => wav(all) };
}
