// Labels the built-in calls and compares with the known answers. The tagger never sees the answers.
// node tools/label-calls.mjs v3 [seed] [--check: only compare what's already labelled]
import { mkdir, writeFile, access } from "node:fs/promises"; import { calls } from "../lib/store.mjs"; import { tag, truth } from "../lib/tagger.mjs";
const [v = "v4", seed] = process.argv.slice(2).filter(x => !x.startsWith("--")), check = process.argv.includes("--check"), dir = new URL("../data/tags/", import.meta.url); await mkdir(dir, { recursive: true });
export async function score(list) { const r = {}; for (const c of list) { const t = truth(c), set = c.s.heldout ? "held back" : "seen"; for (const k of ["purpose", "reason"]) if (t[k] && c.tags) { const x = (r[`${k}, ${set}`] ??= { right: 0, all: 0, wrong: [] }); x.all++; t[k] === c.tags[k] ? x.right++ : x.wrong.push(`${c.id}: said “${c.tags[k]}”, should be “${t[k]}”`); } } return r; }
if (process.argv[1]?.endsWith("label-calls.mjs")) {
  const l = (await calls()).filter(c => c.script === v && (!seed || c.seed === +seed));
  for (const c of l) if (!check && !c.tags) { c.tags = await tag(c.turns); await writeFile(new URL(c.id + ".json", dir), JSON.stringify(c.tags)); }
  const r = await score(l); for (const [k, x] of Object.entries(r)) console.log(`${k}: ${x.right} of ${x.all}`, ...x.wrong.map(w => "\n   " + w)); console.log("no usable quote:", l.filter(c => c.tags && !c.tags.quote).length);
}
