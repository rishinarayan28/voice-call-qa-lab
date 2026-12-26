// Makes every built-in call's audio ahead of time, so calls open at once. node tools/make-voices.mjs [v4 v1 …]
import { calls } from "../lib/store.mjs"; import { render, voiceFor, stopVoice } from "../lib/voice.mjs";
const all = (await calls()).filter(c => c.s.kind !== "own"), vs = process.argv.slice(2); for (const v of vs.length ? vs : ["v4", "v1", "v3", "v2"]) { for (const c of all.filter(c => c.script === v)) await render(c.turns.map(t => ({ voice: voiceFor(t.who, c.s.caller), text: t.text || "...", phone: t.who === "customer" }))); console.log(v, "done"); } stopVoice();
