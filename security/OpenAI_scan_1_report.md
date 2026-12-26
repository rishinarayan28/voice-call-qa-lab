# Security Review: voice-call-qa-lab

## Scope

Repository-wide static security scan of all 13 reviewed runtime/source files, including two runtime prompt files added back after deterministic inventory generation. The repository-wide inventory used 11 source-like files plus agent/v1.txt and agent/v2.txt.

- Scan mode: repository
- Target kind: git_worktree
- Target ID: sha256:5433c52ea7716f7c08102f4da3d424425bc11642f735a7408b595035adfb83be
- Revision: 3a548dd
- Snapshot digest: codex-security-snapshot/v1:sha256:e1dd7da841fb1e046601ac4038e2907cbbaf8266a2122b56734eea5375187a04
- Inventory strategy: repository
- Included paths: .
- Excluded paths: .git/, node_modules/, data/, test/, scan-output/
- Runtime or test status: No project tests were run. A disposable HTTP PoC attempt was blocked before the request because sandbox policy denied listening on 127.0.0.1:48124 with EPERM.
- Artifacts reviewed: artifacts/01_context/threat_model.md, artifacts/01_context/preflight_result.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/03_coverage/reviewed_surfaces.md, artifacts/05_findings/validation_summary.md, artifacts/05_findings/cross_origin_audio_generation/candidate_ledger.jsonl, artifacts/05_findings/cross_origin_audio_generation/validation_report.md, artifacts/05_findings/cross_origin_audio_generation/attack_path_analysis_report.md
- Scan context: Attacker model supplied by user: malicious website open in same browser, malicious call text, or malicious model output; one user on one laptop.

Limitations and exclusions:
- Capability preflight returned incomplete because active multi-agent runtime mode and usable worker capacity were unknown. No subagents were used; all reviewed work was completed by the parent agent.
- The generated runtime inventory excluded test/\*\* by default. test/app-security.test.mjs, test/checks.test.mjs, and test/browser.mjs were read as supporting evidence, but test/ui.mjs was not reviewed and no tests were executed.
- The HTTP reproduction could not bind a local socket in this environment, so browser-to-loopback behavior and actual say process load were not observed dynamically.
- Excluded test/\*\*: Test-only code is excluded from deployed runtime review by the repository-wide inventory workflow; app-security, checks, and browser helper tests were inspected as supporting evidence, but test/ui.mjs was not reviewed and tests were not run.
- Excluded data/\*\*: Local generated data/cache directory; no files were present in the repository during inventory generation.
- Excluded scan-output/\*\*: Scan artifacts generated during this scan and intentionally excluded from target-code review.
- Excluded .git/\*\* and node_modules/\*\*: Repository metadata and dependencies/generated code are outside source/runtime code review scope; package.json declares zero dependencies.

### Scan Summary

| Field | Value |
| --- | --- |
| Reportable findings | 1 |
| Severity mix | low: 1 |
| Confidence mix | medium: 1 |
| Coverage | complete |
| Validation mode | Parent-agent source review and static source-to-sink validation; one bounded realistic HTTP PoC attempted in a disposable copy. |

Canonical artifacts: `scan-manifest.json`, `findings.json`, and `coverage.json`. This report is a deterministic projection of those files.

## Threat Model

A one-user local Node application serves a browser UI, stores call/review data as JSON, invokes macOS say, and calls fixed loopback Ollama. A malicious website in the same browser and malicious call/model text are the relevant attackers; browser-to-loopback requests, prompt trust, local filesystem, and process boundaries matter.

### Assets

- Local call transcripts and scenario facts
- Review edits, tests, and JSON record integrity
- Local speech/model service availability

### Trust Boundaries

- Browser origin to loopback HTTP server
- Untrusted customer/model text to prompt and DOM
- Node process to filesystem, macOS say, and local Ollama

### Attacker Capabilities

- Issue cross-origin requests from a malicious website open in the same browser
- Supply malicious call text or induce malicious model output

### Security Objectives

- Prevent cross-origin state changes and data disclosure
- Keep text from becoming script or command input
- Constrain local process and filesystem effects

### Assumptions

- One user on one laptop
- Server binds to 127.0.0.1
- Local OS compromise and malicious local users are out of scope

## Findings

| Finding | Severity | Confidence |
| --- | --- | --- |
| [Cross-origin audio requests can trigger local speech generation](#finding-1) | low | medium |

### Confidence Scale

| Label | Meaning |
| --- | --- |
| high | Direct evidence supports the finding with no material unresolved blocker. |
| medium | Evidence supports a plausible issue, but material runtime or reachability proof remains. |
| low | Evidence is incomplete and the item is retained only for explicit follow-up. |

<a id="finding-1"></a>

### [1] Cross-origin audio requests can trigger local speech generation

| Field | Value |
| --- | --- |
| Severity | low |
| Confidence | medium |
| Confidence rationale | The missing GET Origin guard and route-to-say/cache path are directly visible in source. A disposable HTTP reproduction was attempted but the environment denied loopback binding with EPERM, so actual browser reachability and process load were not observed. |
| Category | Cross-origin request resource exhaustion |
| CWE | CWE-352, CWE-400 |
| Affected lines | server.mjs:54, server.mjs:56, lib/voice.mjs:13-20 |

#### Summary

A malicious website can issue a simple GET to the loopback audio route. Because the server checks Origin only for non-GET methods, the request reaches audio rendering and can start macOS say processes and write cache files for uncached call lines. Browser response protections prevent the page from reading audio; the impact is limited to local resource consumption.

#### Root Cause

The server applies the cross-origin request guard only to non-GET methods, but the audio GET performs local work. The violated invariant is that a page from another origin must not be able to invoke resource-consuming local actions without a same-origin authorization signal.

**Origin check is limited to non-GET requests** — `server.mjs:54`

GET requests skip the only request-origin enforcement in the server.

```javascript
if (q.method !== "GET" && (!q.headers.origin || !HOSTS.has(q.headers.origin.replace(/^http:\/\//, "")))) throw new Bad(403, "Blocked: that came from another site.");
```

**Audio GET directly calls render** — `server.mjs:56`

A matching cross-origin GET reaches rendering for the selected stored call.

```javascript
if (a) return send(200, "audio/wav", (await render(lines(await need(a[1])))).wav());
```

**Cache miss launches say and writes a WAV** — `lib/voice.mjs:13-20`

An uncached line starts a local speech child process and persists a generated audio file.

```javascript
try { return pcm(await readFile(file)); } catch {}
if (!making.has(key)) making.set(key, (async () => {
  await mkdir(DIR, { recursive: true }); const tmp = DIR + randomUUID() + ".wav";
  await new Promise((ok, no) => {
    const p = spawn("/usr/bin/say", ["-v", voice, "-r", "178", "-o", tmp, "--file-format=WAVE", `--data-format=LEI16@${RATE}`, "-f", "-"], { stdio: ["pipe", "ignore", "ignore"], timeout: 30000 });
    p.on("error", no); p.on("close", c => c ? no(new Error("The Mac voice could not read this line.")) : ok()); p.stdin.on("error", () => {}); p.stdin.end(speakable(text));
  }).catch(async e => { await rm(tmp, { force: true }); throw e; });
  await rename(tmp, file);
```

#### Validation

The route and local TTS/cache sink are directly connected in source. The PoC could not start its disposable server because the environment denied listening on 127.0.0.1:48124 with EPERM. No browser or say invocation was observed dynamically.

Validation method: Static source-to-sink trace; bounded realistic HTTP reproduction attempted in a disposable copy.

**Origin check is limited to non-GET requests** — `server.mjs:54`

GET requests skip the only request-origin enforcement in the server.

```javascript
if (q.method !== "GET" && (!q.headers.origin || !HOSTS.has(q.headers.origin.replace(/^http:\/\//, "")))) throw new Bad(403, "Blocked: that came from another site.");
```

**Audio GET directly calls render** — `server.mjs:56`

A matching cross-origin GET reaches rendering for the selected stored call.

```javascript
if (a) return send(200, "audio/wav", (await render(lines(await need(a[1])))).wav());
```

**Cache miss launches say and writes a WAV** — `lib/voice.mjs:13-20`

An uncached line starts a local speech child process and persists a generated audio file.

```javascript
try { return pcm(await readFile(file)); } catch {}
if (!making.has(key)) making.set(key, (async () => {
  await mkdir(DIR, { recursive: true }); const tmp = DIR + randomUUID() + ".wav";
  await new Promise((ok, no) => {
    const p = spawn("/usr/bin/say", ["-v", voice, "-r", "178", "-o", tmp, "--file-format=WAVE", `--data-format=LEI16@${RATE}`, "-f", "-"], { stdio: ["pipe", "ignore", "ignore"], timeout: 30000 });
    p.on("error", no); p.on("close", c => c ? no(new Error("The Mac voice could not read this line.")) : ok()); p.stdin.on("error", () => {}); p.stdin.end(speakable(text));
  }).catch(async e => { await rm(tmp, { force: true }); throw e; });
  await rename(tmp, file);
```

#### Dataflow

Cross-origin browser GET -\> loopback audio route -\> stored call lines -\> TTS cache lookup -\> /usr/bin/say and WAV cache write on miss.

- **Source:** Malicious page controls request timing and a guessed/known call ID.

- **Sink:** macOS /usr/bin/say child process and local audio cache file.

- **Outcome:** Transient CPU, child-process, and disk work on one laptop; the page cannot read the response body.

**Origin check is limited to non-GET requests** — `server.mjs:54`

GET requests skip the only request-origin enforcement in the server.

```javascript
if (q.method !== "GET" && (!q.headers.origin || !HOSTS.has(q.headers.origin.replace(/^http:\/\//, "")))) throw new Bad(403, "Blocked: that came from another site.");
```

**Audio GET directly calls render** — `server.mjs:56`

A matching cross-origin GET reaches rendering for the selected stored call.

```javascript
if (a) return send(200, "audio/wav", (await render(lines(await need(a[1])))).wav());
```

**Cache miss launches say and writes a WAV** — `lib/voice.mjs:13-20`

An uncached line starts a local speech child process and persists a generated audio file.

```javascript
try { return pcm(await readFile(file)); } catch {}
if (!making.has(key)) making.set(key, (async () => {
  await mkdir(DIR, { recursive: true }); const tmp = DIR + randomUUID() + ".wav";
  await new Promise((ok, no) => {
    const p = spawn("/usr/bin/say", ["-v", voice, "-r", "178", "-o", tmp, "--file-format=WAVE", `--data-format=LEI16@${RATE}`, "-f", "-"], { stdio: ["pipe", "ignore", "ignore"], timeout: 30000 });
    p.on("error", no); p.on("close", c => c ? no(new Error("The Mac voice could not read this line.")) : ok()); p.stdin.on("error", () => {}); p.stdin.end(speakable(text));
  }).catch(async e => { await rm(tmp, { force: true }); throw e; });
  await rename(tmp, file);
```

#### Reachability

The attacker needs the local app running and the user to visit an attacker-controlled page. A GET to the known loopback port needs no preflight; the exact Host is accepted and GET skips Origin validation.

- **Attacker:** Malicious website open in the same browser.

- **Entry point:** GET /api/calls/\<id\>/audio on 127.0.0.1:4173 (default port).

- **Outcome:** The page can induce local rendering work but cannot read the audio because CORS is absent and CORP is same-origin.

#### Severity

**Low** — A user who opens a malicious page while the local app is running can trigger uncached local speech generation through a cross-origin GET. The endpoint is loopback-only, the request selects existing calls rather than arbitrary text, and per-line cache/deduplication limits repeat work. The likely impact is transient resource pressure on one laptop, so Low is appropriate.

A reproduced browser request showing substantial sustained CPU or disk exhaustion across ordinary call sets would raise impact; proof that browser requests cannot reach the handler or that a route token/concurrency control prevents rendering would lower or remove the finding.

#### Remediation

Protect the audio-generation route with a same-origin authorization signal, such as a per-session unguessable token required on the request, and add a global concurrency limit for speech generation.

Tests:
- A request initiated by an external origin cannot trigger TTS or create an audio cache file.
- Same-origin playback continues to work with the authorization signal.
- Parallel uncached audio requests remain below the configured speech-generation concurrency limit.

Preventive controls:
- Treat side-effectful GET handlers as CSRF-sensitive even when response bytes are unreadable cross-origin.
- Apply a global concurrency budget to OS subprocess work.
- Keep Origin/Fetch Metadata checks aligned with every route that causes local side effects.

## Reviewed Surfaces

| Surface | Risk Area | Outcome | Notes |
| --- | --- | --- | --- |
| HTTP origin and state-changing request handling | CSRF and request abuse | Rejected | Exact Host allowlist and accepted-Origin check for non-GET operations; body size and content type are bounded. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Cross-origin audio generation | Local resource exhaustion | Reported | GET audio route bypasses Origin validation and can invoke local TTS/cache writes on a miss; Low severity. Runtime reproduction blocked by sandbox bind policy. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/cross_origin_audio_generation/candidate_ledger.jsonl, artifacts/05_findings/cross_origin_audio_generation/validation_report.md, artifacts/05_findings/cross_origin_audio_generation/attack_path_analysis_report.md |
| Browser rendering and cross-origin reads | XSS and data confidentiality | Rejected | DOM/text rendering, CSP, CORP, and absent CORS allow header prevent a surviving injection or read path. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Model prompt and action boundary | Prompt injection and excessive agency | Rejected | Actions are enum-constrained and used for evaluation only; no business action executor is present. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Text-to-speech process boundary | Command injection | Rejected | Fixed executable/argument vector, stdin text, bracket/control filtering. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| JSON and filesystem operations | Path traversal and arbitrary file access | Rejected | Run identifiers are validated before path use and static files use a fixed allowlist; QA_DATA is operator-controlled. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Local model network client | SSRF | Rejected | Fixed loopback Ollama URL; no attacker-controlled destination. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Request and model resource controls | Denial of service | Rejected | Request size/time bounds and one in-flight model test gate; audio route tracked separately. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Local data confidentiality and secrets | Sensitive data exposure | Rejected | No public bind or CORS exposure; browser same-origin protections prevent cross-origin response reads. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Developer generation and test-only surfaces | Non-runtime code | Not applicable | Not deployed server surfaces. Three supporting tests were read but no test suite was run. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Runtime prompt files | Model instruction boundary | Rejected | Both loaded prompt files were added back to the deterministic worklist; no privileged tool/action executor is present. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |

## Open Questions And Follow Up

- What is the practical CPU, process, and disk impact of parallel cross-origin requests across a typical populated call set? The source path is direct, but runtime reproduction was blocked by the local socket sandbox.
  - Follow-up prompt: In a local environment where loopback binding is permitted, reproduce cross-origin GET requests against the audio route for a representative uncached call set and measure say process concurrency, CPU time, and cache growth.
