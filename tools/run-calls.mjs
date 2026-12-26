// node tools/run-calls.mjs v1 [seeds=3] [dev|heldout|all|name,name]   Finished calls are kept, so it can be stopped and restarted.
import { writeFile, readdir } from "node:fs/promises";
import { scenarios } from "../lib/scenarios.mjs";
import { loadScript, guarded, runCall, MODEL } from "../lib/agent.mjs";
const [v = "v1", n = "3", set = "all"] = process.argv.slice(2), dir = new URL("../data/runs/", import.meta.url);
const script = await loadScript(v), have = new Set(await readdir(dir));
for (let seed = 1; seed <= +n; seed++) for (const s of scenarios) {
  if (["dev", "heldout"].includes(set) ? (set === "heldout") !== !!s.heldout : set !== "all" && !set.split(",").includes(s.id)) continue;
  const id = `${s.id}.${v}.${seed}`; if (have.has(id + ".json")) continue;
  const turns = await runCall(script, s, seed, guarded(v));
  await writeFile(new URL(id + ".json", dir), JSON.stringify({ id, scenario: s.id, script: v, seed, model: MODEL, at: new Date().toISOString(), turns }, null, 1));
  console.log(id, turns.length, turns.at(-1).action);
}
