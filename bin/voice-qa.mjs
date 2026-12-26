#!/usr/bin/env node
// The installer and the everyday command. `npx github:rishinarayan28/voice-call-qa-lab` copies the app into ~/.voice-call-qa-lab and opens a guide.
// Needs no admin password. It changes nothing outside that folder, apart from what you say yes to: the AI model, the voices and the Claude connection.
import { spawn, spawnSync } from "node:child_process"; import { existsSync, readFileSync } from "node:fs"; import { chmod, cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"; import { homedir, totalmem } from "node:os"; import { join, resolve } from "node:path"; import { fileURLToPath } from "node:url"; import { createInterface } from "node:readline";
const here = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, ""), HOME = process.env.QA_HOME || join(homedir(), ".voice-call-qa-lab"), APP = join(HOME, "app"), ENV = join(HOME, ".env"), PY = join(HOME, "voice-env/bin/python"), READY = join(HOME, "voice-env/ready"), MODEL = "qwen3:8b", NAME = "voice-call-qa-lab";
const mac = process.platform === "darwin" && process.arch === "arm64", win = process.platform === "win32", tty = process.stdin.isTTY && process.stdout.isTTY, color = (n, t) => process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${n}m${t}\x1b[0m` : t, bold = t => color(1, t), good = t => color(32, t), dim = t => color(90, t);
const CMD = win ? `node "${join(APP, "bin/voice-qa.mjs")}"` : (p => p.includes(" ") ? `"${p}"` : p)(join(HOME, "voice-qa").replace(homedir(), "~")), line = (t = "") => console.log(t);
const has = c => { const r = spawnSync(win ? "where" : "which", [c], { encoding: "utf8" }); return r.status === 0 ? r.stdout.split("\n")[0].trim() : ""; }, run = (c, a, env = {}) => new Promise(ok => { const p = spawn(c, a, { stdio: "inherit", env: { ...process.env, ...env } }); p.on("error", () => ok(1)); p.on("close", c => ok(c ?? 1)); });
const models = async () => { try { return (await (await fetch("http://127.0.0.1:11434/api/tags", { signal: AbortSignal.timeout(2000) })).json()).models.map(m => m.name); } catch { return null; } };
const claudeOn = () => has("claude") && spawnSync("claude", ["mcp", "get", NAME], { stdio: "ignore", timeout: 20000 }).status === 0, keys = () => existsSync(ENV) ? readFileSync(ENV, "utf8") : "", hasKey = k => new RegExp(`^${k}=.+`, "m").test(keys());
const ask = (q, secret) => new Promise(ok => { const r = createInterface({ input: process.stdin, output: process.stdout, terminal: true }); let shown = false; if (secret) r._writeToOutput = s => { if (!shown) { process.stdout.write(q); shown = true; } if (/[\r\n]/.test(s)) process.stdout.write("\n"); }; r.on("SIGINT", () => { line("\nStopped. Run it again any time; finished steps are kept."); process.exit(130); }); r.question(q, a => { r.close(); ok(a.trim()); }); });
const yes = async q => tty && /^(y|yes|)$/i.test(await ask(`${q} ${dim("[Y/n]")} `));
const open = u => { const [c, a] = win ? ["cmd", ["/c", "start", "", u]] : [process.platform === "darwin" ? "open" : "xdg-open", [u]]; if (process.env.QA_NO_OPEN) return; spawn(c, a, { stdio: "ignore", detached: true }).on("error", () => {}).unref(); };

async function install() { // your calls and keys live beside the app, so an update never touches them
  const v = JSON.parse(await readFile(join(here, "package.json"), "utf8")).version; await mkdir(join(HOME, "data"), { recursive: true });
  if (resolve(here) !== resolve(APP)) {
    if (existsSync(APP) && JSON.parse(await readFile(join(APP, "package.json"), "utf8").catch(() => "{}")).name !== NAME) { console.error(`${APP} holds something else. Move it first.`); process.exit(1); }
    const next = join(HOME, "app.new"); await rm(next, { recursive: true, force: true }); await mkdir(next); for (const f of ["package.json", "server.mjs", "bin", "agent", "lib", "public", "tools", "voice/words.txt", "voice/worker.py", "voice/requirements.txt", "data", "demo/site", "docs", "licenses", "README.md"]) if (existsSync(join(here, f))) await cp(join(here, f), join(next, f), { recursive: true, filter: s => !/^[\\/]data[\\/](audio|calls|reviews|recordings|checker\.json|rules\.json|[^\\/]*\.(log|pid))$/.test(s.slice(here.length)) });
    await rm(APP, { recursive: true, force: true }); await rename(next, APP);
  }
  for (const f of ["noisy.json", "passrate.json"]) if (!existsSync(join(HOME, "data", f)) && existsSync(join(APP, "data", f))) await cp(join(APP, "data", f), join(HOME, "data", f));
  if (!win) { const q = s => `'${s.replaceAll("'", `'\\''`)}'`; await writeFile(join(HOME, "voice-qa"), `#!/bin/sh\nQA_HOME=${q(HOME)} exec ${q(process.execPath)} ${q(join(APP, "bin/voice-qa.mjs"))} "$@"\n`); await chmod(join(HOME, "voice-qa"), 0o755); }
  line(`${good("✓")} Installed version ${v} in ${HOME.replace(homedir(), "~")}`);
}
async function status() {
  const m = await models(), row = (ok, n, t) => line(`  ${ok ? good("✓") : dim("○")} ${n.padEnd(22)} ${t}`); line(bold("\nWhat is ready"));
  row(existsSync(APP), "Demo, saved calls", existsSync(APP) ? "ready, needs nothing else" : "not installed"); row(m?.includes(MODEL), "AI model", m == null ? "Ollama isn't open, or isn't installed" : m.includes(MODEL) ? "ready" : "not downloaded yet"); row(existsSync(READY), "Natural voices and mic", existsSync(READY) ? "ready" : mac ? "not installed yet" : "need a Mac with Apple Silicon"); row(claudeOn(), "Claude Code", claudeOn() ? "connected" : has("claude") ? "not connected yet" : "Claude Code isn't installed (optional)"); row(hasKey("BOLNA_API_KEY"), "Bolna", hasKey("BOLNA_API_KEY") ? "key saved" : "no key (optional)"); row(hasKey("VAPI_API_KEY"), "Vapi", hasKey("VAPI_API_KEY") ? "key saved" : "no key (optional)");
}
function help() {
  line(bold("\nHow to use it")); for (const [c, t] of [["demo", "Look around: 276 saved calls with sound. Needs no AI."], ["start", "Open the full app: Live Call, new checks, your own calls."], ["setup", "Go through the setup steps again."], ["connect claude", "Let Claude Code read your QA Lab."], ["connect bolna", "Save a Bolna key, to import finished calls. Also: connect vapi"], ["check", "Test the agent on 8 important calls (about 5 minutes)."], ["status", "See what is ready."], ["remove", "See how to uninstall it."]]) line(`  ${CMD} ${c.padEnd(15)} ${dim(t)}`);
  line(`\nFirst time? Run ${bold(`${CMD} demo`)} and follow Start Here.`);
}
async function model() {
  const m = await models(); if (m?.includes(MODEL)) return line(`${good("✓")} The AI model is ready.`); if (m == null) return line(has("ollama") ? "Ollama is installed but not open. Open it, then run setup again." : `Install Ollama from ${bold("https://ollama.com")}, open it, then run setup again.`);
  if (totalmem() < 12e9) line("This computer has under 12 GB of memory, so the AI may be very slow."); if (await yes(`Download the AI model ${MODEL}? It is about 5 GB.`)) line(await run("ollama", ["pull", MODEL]) ? "The download didn't finish. Run setup again to continue it." : `${good("✓")} The AI model is ready.`); else line("Skipped.");
}
async function voices() {
  if (existsSync(READY)) return line(`${good("✓")} The voices are ready.`); if (!mac) return line("The natural voices need a Mac with Apple Silicon. The demo has sound on any computer."); const uv = has("uv"); if (!uv) return line(`The voices need uv, a free Python tool. Install it from ${bold("https://docs.astral.sh/uv/")}, then run setup again.`);
  if (!await yes("Install the natural Hindi voices and the microphone? About 2 GB.")) return line("Skipped. The Mac's built-in voice will be used.");
  const dir = join(HOME, "voice-env"); if (await run(uv, ["venv", "--allow-existing", "--python", "3.12", dir]) || await run(uv, ["pip", "install", "--python", PY, "-r", join(APP, "voice/requirements.txt")])) return line("The voices didn't install. Run setup again to retry.");
  line("Downloading and trying the voices…"); const wav = join(HOME, "try.wav"), p = spawnSync(PY, ["-I", join(APP, "voice/worker.py")], { input: [{ id: 1, op: "say", text: "नमस्ते", voice: "hf_beta", out: wav }, { id: 2, op: "hear" }].map(x => JSON.stringify(x) + "\n").join(""), encoding: "utf8", env: { ...process.env, HF_HUB_OFFLINE: process.env.HF_HUB_OFFLINE || "0" }, timeout: 18e5, maxBuffer: 1e8 }), bad = !p.stdout || (p.stdout.match(/^\{.*\}$/gm) || []).length < 2 || /"error"/.test(p.stdout); await rm(wav, { force: true });
  if (bad) return line(`The voices didn't start: ${(/"error": "([^"]*)/.exec(p.stdout || "")?.[1] || "no answer").slice(0, 200)}\nRun setup again to retry.`); await writeFile(READY, ""); line(`${good("✓")} The voices are ready.`);
}
async function claude(asked) {
  if (!has("claude")) return line("Claude Code isn't installed, so there is nothing to connect. This step is optional."); if (claudeOn()) return line(`${good("✓")} Claude Code already has a QA Lab connection.`);
  line("Claude will be able to read saved calls and start a Release Check. What it reads is sent to Claude. It can't edit or delete anything."); if (!asked && !await yes("Connect it to Claude Code?")) return line("Skipped.");
  line(await run("claude", ["mcp", "add", "--scope", "user", NAME, "-e", `QA_HOME=${HOME}`, "--", process.execPath, join(APP, "tools/mcp.mjs")]) ? "That didn't work." : `${good("✓")} Connected. Open a new Claude Code session and ask: ${bold("“Which version 1 calls in the QA Lab had serious problems?”")}`);
}
async function key(which) {
  const n = which === "bolna" ? "Bolna" : "Vapi", k = `${n.toUpperCase()}_API_KEY`; if (!tty) return line(`Run this in a terminal, or add ${k}=your-key to ${ENV}`); line(`Your ${n} key stays in ${ENV.replace(homedir(), "~")} on this computer. It is only used to read finished calls.`);
  const v = await ask(`Paste your ${n} key (it won't show), or press Enter to skip: `, true); if (!v) return line("Skipped."); if (!/^[\w.-]{8,300}$/.test(v)) return line("That doesn't look like a key. Nothing was saved.");
  const rest = keys().split("\n").filter(l => l && !l.startsWith(k + "=")); await writeFile(ENV, [...rest, `${k}=${v}`].join("\n") + "\n", { mode: 0o600 }); await chmod(ENV, 0o600); line(`${good("✓")} Saved. Restart the app, then open More > Call Import.`);
}
const env = { QA_HOME: HOME, QA_DATA: join(HOME, "data") };
async function serve(file, port, args = []) {
  const url = `http://localhost:${port}`, up = async () => { try { return /Voice Call QA Lab/.test(await (await fetch(url, { signal: AbortSignal.timeout(1000) })).text()); } catch { return false; } }; if (await up()) { line(`It is already open: ${url}`); return open(url); }
  const p = spawn(process.execPath, [join(APP, file), ...args], { stdio: "inherit", env: { ...process.env, ...env, PORT: String(port) } }), end = new Promise(r => p.on("close", r)); for (const x of ["SIGINT", "SIGTERM"]) process.on(x, () => p.kill()); for (let i = 0; i < 40 && p.exitCode == null; i++) { if (await up()) { line(`${good("✓")} Open ${bold(url)}\n${dim("Keep this window open. Press Control + C to stop.")}`); open(url); break; } await new Promise(r => setTimeout(r, 250)); }
  const c = await end; if (c) { line(`It stopped. If another program uses port ${port}, try: PORT=${port + 10} ${CMD} ${file.includes("demo") ? "demo" : "start"}`); process.exitCode = 1; }
}
const demo = () => serve("tools/serve-demo.mjs", +process.env.PORT || 4174), start = () => mac || process.platform === "darwin" ? serve("server.mjs", +process.env.PORT || 4173) : (line("The full app needs a Mac. Opening the demo instead."), demo());
async function setup() {
  line(bold("\nVoice Call QA Lab")); line("Finds the calls an AI phone agent got wrong, shows the exact line, and tests the fix.\n"); await install();
  if (!tty) { await status(); help(); return; }
  line("The demo works now. The next steps add the full app. You can skip any of them.");
  for (const [i, [t, f]] of [["The AI", model], ["The voices", voices], ["Claude Code (optional)", claude], ["Your own calls (optional)", async () => { if (await yes("Import calls from Bolna or Vapi? You need a key.")) { await key("bolna"); await key("vapi"); } else line("Skipped."); }]].entries()) { line(bold(`\nStep ${i + 1} of 4: ${t}`)); await f(); }
  await status(); help(); line(); if (await yes("Open the demo now?")) await demo();
}
if (+process.versions.node.split(".")[0] < 22) { console.error("This needs Node.js 22 or newer. Get it from https://nodejs.org"); process.exit(1); }
const [c = "setup", x] = process.argv.slice(2); if (!["setup", "help", "--help", "-h"].includes(c) && !existsSync(APP)) await install();
if (c === "setup") await setup(); else if (c === "demo") await demo(); else if (c === "start") await start(); else if (c === "status") await status(); else if (c === "check") process.exitCode = await run(process.execPath, [join(APP, "tools/qa.mjs"), "test", ...process.argv.slice(3)], env);
else if (c === "connect" && x === "claude") await claude(true); else if (c === "connect" && ["bolna", "vapi"].includes(x)) await key(x); else if (c === "remove") line(`To uninstall:\n  1. claude mcp remove --scope user ${NAME}   ${dim("(only if you connected Claude)")}\n  2. Delete the folder ${HOME}\n     ${dim("This also deletes your own calls and saved keys.")}\n  3. ollama rm ${MODEL}   ${dim("(only if nothing else uses this AI model)")}`); else { help(); if (!/help|^-h$/.test(c)) process.exitCode = 1; }
