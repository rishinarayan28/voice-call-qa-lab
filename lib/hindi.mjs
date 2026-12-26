// The voices read Hindi script, but agents write Hinglish in English letters. This converts between the two.
import { readFileSync } from "node:fs";
const TO = new Map(), FROM = new Map();
for (const pair of readFileSync(new URL("../voice/words.txt", import.meta.url), "utf8").split(/\s+/).filter(Boolean)) { const i = pair.indexOf("="), a = pair.slice(0, i), b = pair.slice(i + 1).replaceAll("-", " "); if (!TO.has(a)) TO.set(a, b); if (!FROM.has(b)) FROM.set(b, a); }
for (const [d, r] of [["में", "mein"], ["पे", "pe"], ["आर", "are"], ["रुपये", "rupees"], ["रुपए", "rupees"], ["कल", "kal"], ["इस", "is"], ["दो", "do"], ["आई", "aayi"], ["बाय", "bye"], ["वो", "woh"], ["वह", "woh"], ["यह", "yeh"], ["हूं", "hoon"], ["हु", "hoon"], ["हू", "hoon"], ["हां", "haan"], ["नमस्ती", "namaste"], ["इन्सान", "insaan"], ["के", "ke"], ["ठिक", "theek"], ["आपको", "aapko"], ["अपको", "aapko"], ["हिल्प", "help"], ["फोन", "phone"], ["फोन्", "phone"], ["आर्डर", "order"], ["अडर", "order"], ["ओडर", "order"], ["अकाउन्ट", "account"], ["चाही", "chahiye"], ["आईडी", "ID"]]) FROM.set(d, r);
export const learn = o => { for (const [k, v] of Object.entries(o)) if (!TO.has(k)) TO.set(k, v); };
const N = "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे".split(" ");
export function number(n) {
  if (n < 100) return N[n]; const out = [];
  for (const [v, w] of [[1e7, "करोड़"], [1e5, "लाख"], [1000, "हज़ार"], [100, "सौ"]]) if (n >= v) { out.push(number(Math.floor(n / v)), w); n %= v; }
  if (n) out.push(N[n]); return out.join(" ");
}
const digits = s => [...s].map(d => N[+d]).join(" ");
const split = t => t.normalize("NFC").replace(/([A-Za-z]{2,3})-(\d+)/g, (_, a, b) => `${[...a.toLowerCase()].map(c => TO.get(c)).join(" ")} ${digits(b)}`) // order numbers, digit by digit
  .replace(/(?:Rs\.?|₹)\s*(\d[\d,]*)/gi, (_, n) => `${number(+n.replace(/,/g, ""))} रुपये`).replace(/(\d+(?:\.\d+)?)\s*%/g, "$1 परसेंट").replace(/_/g, " ");
export const unknown = t => [...new Set((split(t).toLowerCase().match(/[a-z']+/g) || []).filter(w => !TO.has(w)))];
export const toHindi = t => split(t).replace(/\d[\d,]*/g, m => { const s = m.replace(/,/g, ""); return s.length > 7 || /^0\d/.test(s) ? digits(s) : number(+s); }).replace(/[A-Za-z']+/g, w => TO.get(w.toLowerCase()) || w).replace(/\s+/g, " ").trim();
// Speech recognition writes Hindi script. The safety rules read English letters, so it is spelled back out.
const C = { क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", ळ: "l" };
const V = { "ा": "aa", "ि": "i", "ी": "i", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e" }, I = { अ: "a", आ: "aa", इ: "i", ई: "i", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e" };
function spell(w) {
  const s = [...w.normalize("NFD").replace(/\u093c/g, "")], u = []; // units: [consonant, vowel or null]
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (C[c]) { let v = "a", d = true; if (V[s[i + 1]]) { v = V[s[++i]]; d = false; } else if (s[i + 1] === "्") { v = ""; d = false; i++; } u.push([C[c], v, d]); } else if (I[c]) u.push(["", I[c], false]); else if (c === "ं" || c === "ँ") u.push(["n", "", false]); else if (/[०-९]/.test(c)) u.push([String(c.charCodeAt(0) - 0x966), "", false]); }
  for (let i = u.length - 1; i > 0; i--) if (u[i][2] && (i === u.length - 1 || (u[i + 1][1] && i > 0 && u[i - 1][1]))) u[i][1] = ""; // the silent "a"
  return u.map(x => x[0] + x[1]).join("");
}
// English shop words come back spelled many ways ("अर्डर", "ओर्डर"). If only the vowels differ from a known one, it is that word.
const bones = w => (/^[\u0904-\u0914]/.test(w) ? "अ" : "") + w.normalize("NFD").replace(/[^\u0915-\u0939]/g, ""), SHOP = new Map(["order", "refund", "cancel", "payment", "exchange", "confirm", "charge", "discount", "delivery", "pickup"].map(w => [bones(TO.get(w)), w]));
const shop = w => { const b = bones(w); return b.length > 2 ? SHOP.get(b) : undefined; };
export const toRoman = t => t.normalize("NFC").replace(/[\u0900-\u0963\u0966-\u097f]+/g, w => FROM.get(w) || shop(w) || spell(w)).replace(/[।॥]/g, ".");
