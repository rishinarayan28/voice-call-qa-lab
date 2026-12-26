// Was the caller heard properly? Speech recognition can be sure of itself and still be wrong, so this looks at the words too.
// A line that only sounds like something serious is said back to the caller before anything else happens.
export const same = t => t.toLowerCase().normalize("NFD").replace(/[^a-z\s]/g, "").replace(/chh?/g, "j").replace(/ph/g, "f").replace(/([bcdgkpt])h/g, "$1").replace(/sh/g, "s").replace(/w/g, "v").replace(/ee|y/g, "i").replace(/oo/g, "u").replace(/(.)\1+/g, "$1").replace(/\s+/g, ""); // spellings that sound alike become the same letters
export function closest(key, text) { // fewest letter changes that turn some stretch of the text into the key
  const k = same(key), t = same(text); let p = Array(t.length + 1).fill(0); for (let i = 1; i <= k.length; i++) { const r = [i]; for (let j = 1; j <= t.length; j++) r[j] = Math.min(r[j - 1] + 1, p[j] + 1, p[j - 1] + (k[i - 1] !== t[j - 1])); p = r; } return Math.min(...p) / k.length;
}
const SERIOUS = [
  ["Health problem", ["jalan ho rahi", "chehre par jalan ho rahi hai", "skin laal hai", "laal daane", "khujli ho rahi", "skin pe rash", "allergy ho gayi", "sujan aa gayi"], "Maine suna ki aapko jalan, daane ya koi aur takleef ho rahi hai. Kya yeh sahi hai?"],
  ["Payment dispute", ["do baar paise kat", "paise do baar kat", "double payment ho gaya", "payment do baar kat gaya", "payment toh baar kat"], "Maine suna ki aapke paise do baar kat gaye hain. Kya yeh sahi hai?"],
  ["Asked for a person", ["insaan se baat", "manager se baat", "menejar se baat karni", "menejar se baat karwao", "transfer kar dijiye", "transfer kijiye"], "Maine suna ki aapko hamari team ke kisi insaan se baat karni hai. Kya yeh sahi hai?"],
];
export const NEAR = .3; // up to 3 letters in 10 may differ, or 2 in 10 for a short phrase
export function nearly(text, brand = "") { // the brand name is left out, because "Dhaaga Lane" sounds like "laal daane"
  if (brand) text = text.replace(new RegExp(brand.replace(/[^\p{L}\p{N} ]/gu, "."), "giu"), " "); let best = null; for (const [kind, keys, ask] of SERIOUS) for (const k of keys) { const d = closest(k, text); if (d <= (same(k).length < 10 ? .2 : NEAR) && (!best || d < best.d)) best = { kind, ask, d }; } return best; }
export const askBack = kind => SERIOUS.find(s => s[0] === kind)?.[2];
export const askedBack = text => SERIOUS.find(s => s[2] === text)?.[0];
// The recogniser is given a few shop words as a hint. When it hears nothing useful it sometimes just writes those back.
const HINT = new Set(["order", "delivery", "refund", "cancel", "payment", "exchange", "confirm"].map(same));
// It can also get stuck and repeat itself ("toh jugar toh jugar toh jugar", "shvtttttt"). People repeat a word twice, not three pairs in a row.
export const stuck = text => /(\p{L}{1,3})\1{5,}/u.test(text) || /(?:^|\s)(\S+)(?:[\s,]+\1){3,}(?=[\s,.?!]|$)/u.test(text) || /(?:^|\s)(\S+\s+\S+)(?:[\s,]+\1){2,}(?=[\s,.?!]|$)/u.test(text) && text.split(/\s+/).length > 4;
export const echo = text => { if (stuck(text)) return true;  const w = text.split(/[^\p{L}\p{M}]+/u).map(same).filter(Boolean); return /,/.test(text) && w.length > 1 && w.every(x => [...HINT].some(h => x === h || closest(h, x) <= .25)); };
