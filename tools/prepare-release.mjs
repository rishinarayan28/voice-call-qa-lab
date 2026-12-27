#!/usr/bin/env node
// npm run release:check : tests everything, makes the clean public copy and shows what would change. It never commits or uploads.
// Words that must not appear in public go in .private-words, one on each line. That file is never copied or tracked.
import { spawn, spawnSync } from "node:child_process"; import { existsSync } from "node:fs"; import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path"; import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url)), pub = resolve(process.env.QA_PUBLIC || join(root, "../07_QA_Lab_to_share"));
const stop = m => { console.error(`\nSTOPPED: ${m}\nNothing was uploaded.`); process.exit(1); };
const git = (dir, ...a) => { const r = spawnSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1e8 }); if (r.status) stop(`git ${a[0]} failed in ${dir}: ${r.stderr.trim()}`); return r.stdout; };

// 1. Both folders must be in a known state before anything is replaced.
if (!existsSync(join(root, ".git"))) stop("this folder has no change history (git) yet.");
if (!existsSync(join(pub, ".git"))) stop(`${pub} is not the public copy (it has no git history).`);
if (!existsSync(join(root, ".private-words"))) stop("the .private-words file is missing, so private names can't be checked.");
const words = (await readFile(join(root, ".private-words"), "utf8")).split("\n").map(w => w.trim().toLowerCase()).filter(Boolean); if (!words.length) stop(".private-words is empty.");
if (git(root, "status", "--porcelain").trim()) stop("there are unsaved changes here. Commit them first.");
if (git(pub, "diff", "--name-only").trim() || git(pub, "ls-files", "--others", "--exclude-standard").trim()) stop(`someone edited ${pub} directly. Move those edits into this folder first, or they would be lost.`);
const read = f => readFile(join(root, f), "utf8"), v = JSON.parse(await read("package.json")).version;
for (const [f, want] of [["README.md", `voice-call-qa-lab#v${v}\n`], ["CHANGELOG.md", `\n## ${v} (`], ["tools/mcp.mjs", `version: "${v}"`]]) if (!(await read(f)).includes(want)) stop(`${f} doesn't name version ${v}, which is the version in package.json.`);
git(pub, "fetch", "--quiet", "origin"); if (git(pub, "rev-parse", "HEAD") !== git(pub, "rev-parse", "@{upstream}")) stop("the public copy and GitHub are not on the same version.");

// 2. Every test, all at once. Each group uses its own port and its own empty data folder.
const run = name => new Promise(done => { const t = Date.now(), p = spawn("npm", ["run", "--silent", name], { cwd: root }); let out = ""; p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d); p.on("error", e => done({ name, bad: true, out: e.message })); p.on("close", code => { console.log(`${code ? "FAIL" : "PASS"}  ${name}  (${Math.round((Date.now() - t) / 1000)} s)`); done({ name, bad: code !== 0, out }); }); });
console.log("Running the tests..."); const results = await Promise.all(["test", "test:install", "test:demo", "test:ui1", "test:ui2"].map(run)), failed = results.filter(r => r.bad);
if (failed.length) { for (const f of failed) console.error(`\n--- ${f.name}\n${f.out.slice(-3000)}`); stop("a test failed. The public copy was not touched."); }
if (git(root, "status", "--porcelain").trim()) stop("the tests changed files here. Look at them first.");

// 3. Build the copy somewhere temporary and check it before replacing the public one.
const copy = to => { const r = spawnSync(process.execPath, [join(root, "tools/make-copy.mjs"), to], { encoding: "utf8" }); if (r.status) stop((r.stdout + r.stderr).trim()); return r.stdout.trim(); };
const temp = await mkdtemp(join(tmpdir(), "qa-release-")), found = [];
try { copy(temp); for (const f of await readdir(temp, { recursive: true })) { const p = join(temp, f); if (words.some(w => f.toLowerCase().includes(w))) found.push(`${f} (file name)`); if (!(await stat(p)).isFile()) continue; const text = (await readFile(p)).toString("latin1").toLowerCase(), w = words.find(w => text.includes(w)); if (w) found.push(`${f}: "${w}"`); } }
finally { await rm(temp, { recursive: true, force: true }); }
if (found.length) stop(`private words were found. The public copy was not touched.\n${found.join("\n")}`);

// 4. Replace the public copy and show the difference.
console.log("\n" + copy(pub)); git(pub, "add", "-A"); const diff = git(pub, "diff", "--cached", "--stat").trim();
console.log(diff ? `\nWhat would change on GitHub:\n${diff}\n\nREADY, but nothing was uploaded. Pictures, audio and video can't be checked for private words, so look at any new ones yourself.\nUpload only after the owner says yes: commit and push from ${pub}` : "\nThe public copy already matches. There is nothing to publish.");
