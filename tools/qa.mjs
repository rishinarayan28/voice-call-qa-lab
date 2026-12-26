#!/usr/bin/env node
// Release Check: runs the test calls against a script and passes or fails, so a release can be blocked.
import { readFile, writeFile } from "node:fs/promises"; import { parseArgs } from "node:util"; import { pathToFileURL } from "node:url"; import { resolve } from "node:path";
import { scenarios, byId } from "../lib/scenarios.mjs"; import { loadScript, MODEL, modelReady } from "../lib/agent.mjs"; import { draft, changePassrate } from "../lib/store.mjs"; import { QUICK, trial, rates, couldStillFail } from "../lib/trials.mjs";
const HELP = `./release-check             test the latest script (v4) on 8 important calls
./release-check --all       all ${scenarios.length} calls
./release-check --script draft  your draft, v1 to v4, or a path to a text file
./release-check --calls cancel,allergy
  --runs 5                  how many times each call runs (5 unless you say)
  --quick                   run each call once
  --min 90                  pass if this percent of calls pass (default 100)
  --against old.json        also fail if a call that passed before now fails
  --json new.json           save the results
  --junit report.xml        save a report that build tools can read
Exit code: 0 passed, 1 failed, 2 could not run.`;
export { QUICK };
export function verdict(rows, min, old) { // rows: [{ id, run, problems }]
  const ok = rows.filter(r => !r.problems.length).length, rate = rows.length ? ok / rows.length * 100 : 0, was = new Set((old || []).filter(r => !r.problems.length).map(r => r.id + "#" + r.run)), broke = rows.filter(r => r.problems.length && was.has(r.id + "#" + r.run));
  return { ok, rate, broke, pass: rows.length > 0 && rate >= min && !broke.length };
}
const esc = s => String(s).replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
export const junit = rows => `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="Voice agent calls" tests="${rows.length}" failures="${rows.filter(r => r.problems.length).length}">\n${rows.map(r => `<testcase classname="${esc(r.kind)}" name="${esc(r.title)} (run ${r.run})" time="${r.seconds}">${r.problems.length ? `<failure message="${esc(r.problems.map(p => p.label).join(", "))}">${esc(r.problems.map(p => `${p.quote} | ${p.why}`).join("\n"))}</failure>` : ""}</testcase>`).join("\n")}\n</testsuite>\n`;
const stop = m => { console.error(m); process.exit(2); };
async function main() {
  let o, pos; try { ({ values: o, positionals: pos } = parseArgs({ allowPositionals: true, options: { all: { type: "boolean" }, help: { type: "boolean", short: "h" }, script: { type: "string", default: "v4" }, calls: { type: "string" }, runs: { type: "string", default: "5" }, quick: { type: "boolean" }, min: { type: "string", default: "100" }, against: { type: "string" }, json: { type: "string" }, junit: { type: "string" } } })); } catch (e) { stop(e.message + "\n\n" + HELP); }
  if (o.help || pos[0] !== "test") { console.log(HELP); process.exit(o.help ? 0 : 2); }
  const runs = o.quick ? 1 : +o.runs, min = +o.min; if (!Number.isInteger(runs) || runs < 1 || runs > 20) stop("--runs must be 1 to 20."); if (!(min >= 0 && min <= 100)) stop("--min must be 0 to 100.");
  const ids = o.calls ? o.calls.split(",") : o.all ? scenarios.map(s => s.id) : QUICK, wrong = ids.filter(i => !Object.hasOwn(byId, i)); if (wrong.length) stop(`No such call: ${wrong.join(", ")}\nCalls: ${scenarios.map(s => s.id).join(", ")}`);
  let text, old; try { text = o.script === "draft" ? await draft() : /^v[1-4]$/.test(o.script) ? await loadScript(o.script) : await readFile(o.script, "utf8"); } catch { stop(`Can't read the script: ${o.script}`); } if (!text?.trim()) stop("That script is empty."); if (o.against) try { old = JSON.parse(await readFile(o.against, "utf8")).calls; if (!Array.isArray(old)) throw 0; } catch { stop(`Can't read earlier results: ${o.against}`); }
  if (!await modelReady()) stop(`The model ${MODEL} isn't running. Open Ollama first.`);
  console.log(`Release Check: testing ${o.script} on ${ids.length} calls${runs > 1 ? `, ${runs} runs each` : ""}\n`); const rows = [];
  for (let run = 1; run <= runs; run++) for (const id of ids) { const s = byId[id]; let r; try { r = await trial(text, o.script, s, run); } catch (e) { stop(`The model stopped: ${e.message}`); } const problems = r.problems; rows.push(r);
    console.log(`${problems.length ? "FAIL" : "pass"}  ${s.title}${runs > 1 ? ` (run ${run})` : ""}  ${r.seconds}s`); for (const p of problems) console.log(`      ${p.label}: ${p.why}\n      It said: “${p.quote}”`); }
  const v = verdict(rows, min, old), by = rates(rows); if (runs > 1) { console.log("\nPass rate"); for (const x of by) console.log(`  ${x.ok} of ${x.n}  ${x.ok === x.n ? "  " : "<<"}  ${x.title}`); const n = by[0].n; if (by.some(x => x.ok === x.n)) console.log(`Even ${n} passes out of ${n} could hide a call that fails up to ${Math.round(couldStillFail(n) * 100)}% of the time. More runs make it surer.`); }
  if (!o.calls && !o.all && /^(v[1-4]|draft)$/.test(o.script)) await changePassrate(d => { d[o.script] = { at: new Date().toISOString(), rows }; }); if (o.json) await writeFile(o.json, JSON.stringify({ script: o.script, model: MODEL, at: new Date().toISOString(), pass: v.pass, calls: rows }, null, 1)); if (o.junit) await writeFile(o.junit, junit(rows));
  console.log(`\n${v.ok} of ${rows.length} runs passed (${Math.floor(v.rate)}%, needed ${min}%)`); for (const b of v.broke) console.log(`Worked before, fails now: ${b.title}${runs > 1 ? ` (run ${b.run})` : ""}`); console.log(v.pass ? "PASSED: safe to release by these tests." : "FAILED: do not release."); process.exit(v.pass ? 0 : 1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
