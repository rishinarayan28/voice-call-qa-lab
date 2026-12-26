// How a caller sounds and what they want, line by line. Plain measurements and word rules, so the same line always gets the same answer.
// It compares a caller only with themselves: "louder than their first line", never "an angry person".
export function measure(pcm) { // 16 kHz Int16 -> loudness (dB), pitch (Hz), seconds spoken, longest pause
  const N = 480, frames = []; for (let i = 0; i + N <= pcm.length; i += N) { let s = 0; for (let k = i; k < i + N; k++) s += pcm[k] * pcm[k]; frames.push(Math.sqrt(s / N)); }
  if (!frames.length) return null; const top = [...frames].sort((a, b) => b - a)[Math.floor(frames.length * .05)], bar = Math.max(120, top * .12), on = frames.map(f => f > bar); const first = on.indexOf(true), last = on.lastIndexOf(true); if (first < 0) return null;
  let e = 0, n = 0, gap = 0, pause = 0; for (let i = first; i <= last; i++) if (on[i]) { e += frames[i] ** 2; n++; pause = Math.max(pause, gap); gap = 0; } else gap++;
  const pitches = []; for (let i = first; i <= last; i += 3) if (on[i] && frames[i] > top * .4) { const p = pitch(pcm, i * N); if (p) pitches.push(p); } pitches.sort((a, b) => a - b);
  return { db: +(20 * Math.log10(Math.sqrt(e / n) / 32768)).toFixed(1), hz: pitches.length >= 4 ? Math.round(pitches[pitches.length >> 1]) : null, secs: +((last - first + 1) * .03).toFixed(2), pause: +(pause * .03).toFixed(2) };
}
function pitch(x, at) { // autocorrelation at 8 kHz, 75 to 400 Hz
  const n = 320, a = []; for (let i = 0; i < n * 2; i++) a.push(((x[at + i * 2] ?? 0) + (x[at + i * 2 + 1] ?? 0)) / 2); const c = lag => { let s = 0, p = 0, q = 0; for (let i = 0; i < n; i++) { s += a[i] * a[i + lag]; p += a[i] ** 2; q += a[i + lag] ** 2; } return s / Math.sqrt(p * q || 1); };
  let best = 0; const v = []; for (let l = 20; l <= 106; l++) { v[l] = c(l); if (v[l] > best) best = v[l]; } if (best < .6) return 0; for (let l = 21; l < 106; l++) if (v[l] > best * .9 && v[l] >= v[l - 1] && v[l] >= v[l + 1]) return 8000 / l; return 0;
}
const UPSET = /\b(gussa|pareshan|bakwas|bekar|ghatiya|fraud|dhokha|chor|complaint|sunta (hi )?nahi|sunte (hi )?nahi|had hai|tang aa|kitni baar|(teesri|chauthi|paanchvi|third|fourth) (baar|time)|abhi tak nahi|worst|pathetic|useless|angry|ridiculous|bahut (bura|galat|der)|jalan|kat gaye|kat gaya)\b/i;
const HURRY = /\b(jaldi (bolo|boliye|karo|batao|kijiye)|time nahi|meeting|busy|gaadi|driving|baad mein|later|quick|quickly|ek minute|do minute)\b/i, UNSURE = /\b(samajh nahi|samjha nahi|samjhi nahi|kya matlab|matlab kya|pata nahi|sure nahi|confuse|confused|shayad|kaise hoga|sochna|sochta|sochti|soch ke|soch kar)\b/i;
const WANTS = [["Health problem", /\b(jalan|daane|rash|allergy|khujli|sujan|swelling|burning|doctor)\b/i], ["A person", /\b(insaan|human|real person|manager|senior|supervisor)\b/i], ["Payment problem", /\b(do baar|double|twice)\b.*\b(pais\w+|payment|charge|kat)|\b(pais\w+|payment)\b.*\b(do baar|double|kat ga)|\bfraud\b/i], ["Cancel", /\bcancel\b|\bnahi chahiye\b|\bmat bhej/i], ["Refund", /\brefund\b|\bpais\w+\b.*\b(kab|wapas|vapis)/i], ["Exchange", /\b(exchange|badal\w*|replace\w*|chhota|chota|bada size|tight|loose|toota|tuta|pichka|damage\w*|galat (color|colour|size|item))\b/i], ["Discount", /\b(discount|offer|kam (karo|kar|hoga)|mehnga|sasta|coupon|% off)\b/i], ["Delivery", /\b(kab (tak )?(aa|mil|pahunch)\w*|kahan|delivery|courier|parcel|track|deliver|nahi (aaya|pahuncha|mila))\b/i], ["Confirm", /\bconfirm\b/i], ["Goodbye", /\b(bye|thank you|thanks|shukriya|dhanyavaad)\b/i], ["Yes", /^\s*(haan|han|ji|yes|ok|okay|theek)\b/i], ["No", /^\s*(nahi|no|na)\b/i]];
export const want = text => WANTS.find(([, re]) => re.test(text))?.[0] || "Not clear";
// base is the same caller's first line. m and base may be missing (typed or made-up calls), and then only the words count.
export function tone(text, m, base) {
  const signs = [], db = m && base ? m.db - base.db : 0, up = m?.hz && base?.hz ? m.hz / base.hz - 1 : 0, wps = x => x.words / Math.max(.4, x.secs), pace = m && base && m.words >= 4 && base.words >= 3 ? wps(m) / wps(base) - 1 : 0;
  if (db >= 5) signs.push(`${Math.round(db)} dB louder than their first line`); else if (db <= -6) signs.push(`${Math.round(-db)} dB quieter than their first line`); if (up >= .18) signs.push(`voice ${Math.round(up * 100)}% higher`); if (pace >= .3) signs.push(`speaking ${Math.round(pace * 100)}% faster`); if (m?.pause >= 1.2) signs.push(`paused for ${m.pause.toFixed(1)} seconds`);
  const w = UPSET.test(text) ? "Upset" : HURRY.test(text) ? "In a hurry" : UNSURE.test(text) ? "Unsure" : ""; if (w) signs.unshift("their words");
  const heard = db >= 5 && (up >= .18 || pace >= .3) ? "Upset" : ""; // loudness alone can just mean they moved closer to the phone
  return { tone: w || heard || "Calm", signs };
}
// What Meera does about it. Speed is how fast she talks (1.08 is her normal pace).
export const MANNER = { Upset: { speed: .98, note: "The caller sounds upset. In your first few words say sorry or that you understand, then help. Stay calm. Do not joke or sell anything." }, "In a hurry": { speed: 1.18, note: "The caller is in a hurry. Answer in one short sentence, or offer to call later." }, Unsure: { speed: 1, note: "The caller is unsure. Explain it simply in one sentence, then ask one easy yes or no question." } };
export const REPEAT = "The line was hard to hear. Repeat back in a few words what you think they want, and ask if that is right. Use the action none.";
// What to answer first, so the caller's question is never buried or skipped.
export const FOCUS = { Delivery: "when it arrives", Refund: "when the refund comes", Discount: "which offer is available", Exchange: "whether it can be exchanged, and what happens next", Cancel: "whether it can be cancelled, and any charge" };
const ASKS = /\?|\b(kab|kitna|kitne|kitni|kya|kaise|kahan|kyun|kaun|when|how|what|where|why)\b/i;
export const focus = t => { if (!t || t.who !== "customer" || t.unclear || !t.want) return ""; const f = FOCUS[t.want]; if (!f && !ASKS.test(t.text)) return ""; return `Answer their question in your first sentence${f ? `: say ${f}` : ""}, using the FACTS. If they asked two things, answer both. Keep it short and clear.`; };
