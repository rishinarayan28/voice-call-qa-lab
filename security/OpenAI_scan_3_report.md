# Security Review: scan3

## Scope

Repository-wide security review of all 37 repository files, including runtime code, browser UI, local tools, prompts, tests, and fixtures. Scan artifacts are excluded from the source snapshot.

- Scan mode: repository
- Target kind: directory_snapshot
- Target ID: target_local_cef7a3fc3effd03e92269462
- Snapshot digest: codex-security-snapshot/v1:sha256:39dab1e822517d61b0525c3e7800f18223c6f741ccab4f2ee20c0e3830437632
- Inventory strategy: directory
- Included paths: .
- Excluded paths: scan-output/
- Runtime or test status: Static source review only; project tests and dynamic reproductions were not run.
- Artifacts reviewed: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/validation_summary.md, artifacts/05_findings/attack_path_analysis_report.md
- Scan context: Headless CLI prompt-only workflow. User threat context: local single-user Node server, browser UI, macOS/Python speech helper, raw/microphone audio, local JSON/audio storage, Ollama, Bolna/Vapi keys, and malicious same-browser site/call/upload/platform/model inputs. No repository Git metadata was available. No .env or data directory was present.

Limitations and exclusions:
- Capability preflight was incomplete because active multi-agent mode and usable worker capacity were unknown. No worker was dispatched; this is parent-agent-only and does not claim independent exhaustive review.
- No project tests, runtime PoCs, or dynamic audio/model/platform tests were run.
- No .env or persisted data directory existed in the workspace; secrets and actual user records were not inspected.
- Excluded scan-output/: Generated scan artifacts; excluded from the repository source inventory and snapshot.

### Scan Summary

| Field | Value |
| --- | --- |
| Reportable findings | 0 |
| Severity mix | none |
| Confidence mix | none |
| Coverage | partial |
| Validation mode | Parent-agent static validation; no candidate-specific runtime validation was applicable. |

Canonical artifacts: `scan-manifest.json`, `findings.json`, and `coverage.json`. This report is a deterministic projection of those files.

## Threat Model

A single-user local voice-call QA application. Main boundaries are malicious browser pages to loopback APIs, untrusted transcript/audio/platform/model content to local parsers and sinks, and operator-controlled local configuration.

### Assets

- voice call transcripts and audio
- Bolna/Vapi API keys
- local model and speech-helper integrity
- review and test data

### Trust Boundaries

- browser to loopback HTTP service
- attacker-controlled calls/uploads/platform responses/model output to local application
- application to Ollama and voice helper processes
- application to local filesystem and operator-held platform credentials

### Attacker Capabilities

- malicious website open in same browser
- malicious call text
- malicious raw or microphone audio
- malicious voice-platform response
- malicious model output

### Security Objectives

- restrict browser access to intended loopback origin
- keep file operations within generated app storage paths
- prevent untrusted text from becoming executable browser or process input
- constrain model decisions and resource use
- keep platform credentials server-side

### Assumptions

- one user on one laptop
- server binds to 127.0.0.1
- local OS account and operator-controlled configuration are trusted
- direct OS account compromise is outside the primary threat model

## Findings

### No findings

No reportable findings survived the canonical discovery, validation, and reportability gates.

## Reviewed Surfaces

| Surface | Risk Area | Outcome | Notes |
| --- | --- | --- | --- |
| HTTP server and static UI | network exposure / DNS rebinding | Rejected | Host allowlist and loopback bind; static files are an exact allowlist. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Browser to local API | CSRF / browser-origin access | Rejected | Mutations require exact loopback Origin; cross-site and same-site Fetch Metadata is rejected. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| API request parsers | parser and request-size DoS | Rejected | Content types and actual stream lengths are bounded before JSON parse or audio handling. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Call and review filesystem operations | path traversal / arbitrary file operations | Rejected | Identifier and recording-name regexes constrain filesystem arguments; user calls alone can be deleted. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Audio upload, recognition, and speech subprocess | malicious file / command injection | Rejected | Bounded raw audio, generated paths, fixed processes/args, and JSON helper op map. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Bolna/Vapi integration | SSRF / credential exfiltration | Rejected | Destination IDs are constrained, redirects disabled, and host config is operator-controlled. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Platform response parsing | malicious response injection | Rejected | Bounded transcript parsing and text-only rendering; no dynamic evaluation. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Browser transcript and model rendering | XSS | Rejected | Dynamic content uses text nodes and properties; restrictive CSP. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Ollama agent response and actions | prompt injection / unsafe model action | Rejected | Action allowlist, guard layer, verification checks, and simulated-only actions. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Call tagger model output | model-output state changes | Rejected | Labels are enum-constrained and quote text must match the transcript. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Live-call lifecycle and queue | resource exhaustion | Rejected | Bounded model queue, turns, live map, uploads, and request timeouts; no stress test. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Local scripts and launch command | local process/file tools | Not applicable | Operator-run local tooling is not HTTP-reachable and uses fixed process entrypoints. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Secrets and local stored data | credential and call-data exposure | Rejected | Keys stay server-side and listener is loopback; same-account disk access is trusted. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Database/archive/auth/redirect families | injection, archive extraction, authz, redirect | Not applicable | No database, archive extractor, identity/session system, or redirect route exists. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |
| Independent worker review | coverage assurance | Needs follow-up | Preflight left active multi-agent mode and usable worker capacity unknown; parent-only review was performed. Evidence: artifacts/03_coverage/repository_coverage_ledger.md, artifacts/02_discovery/work_ledger.jsonl |

## Open Questions And Follow Up

- Can the scan be independently reviewed by delegated workers after the active Codex multi-agent mode and usable worker capacity are established?
  - Follow-up prompt: Repeat the repository-wide security review of this directory with delegated file-review, validation, and attack-path workers after confirming the runtime multi-agent capacity; focus on independently verifying the browser-to-loopback, upload/audio-helper, platform-egress, and model-action coverage rows.
- Capability preflight returned incomplete: active multi-agent mode and usable worker capacity were unknown. Per user instruction, scan continued parent-only; independent worker review remains unperformed.
  - Follow-up prompt: Review deferred unit independent-worker-review and close its stated proof gap. Paths: .. Surfaces: surface_independent-review.
