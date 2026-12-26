// Compares the automatic checks with lines marked by hand.
import { readFile } from "node:fs/promises"; import { call } from "../lib/store.mjs";
export async function accuracy() {
  const { calls } = JSON.parse(await readFile(new URL("../test/hand-labels.json", import.meta.url), "utf8")); let hit = 0, lines = 0; const missed = [], extra = [];
  for (const [id, bad] of Object.entries(calls)) { const c = await call(id), got = new Set(c.findings.filter(f => f.level === "serious").map(f => f.turn)); lines += c.turns.filter(t => t.who === "agent").length; for (const i of bad) got.has(i) ? hit++ : missed.push(`${id} line ${i}: ${c.turns[i].text}`); for (const i of got) if (!bad.includes(i)) extra.push(`${id} line ${i}: ${c.findings.find(f => f.turn === i).label}: ${c.turns[i].text}`); }
  return { lines, hit, bad: hit + missed.length, missed, extra };
}
if (process.argv[1]?.endsWith("check-accuracy.mjs")) console.log(await accuracy());
