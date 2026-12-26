# Security Review: scan4

## Scope

Repository-wide review of the local single-user Voice Call QA Lab. Static parent-agent pass; no source files modified.

- Scan mode: repository
- Target kind: directory_snapshot
- Target ID: scan4
- Revision: unknown
- Snapshot digest: codex-security-snapshot/v1:sha256:29e3f7add176751bc433fe5b692a1b3caabbda533461f9a6be81bd114d64e397
- Inventory strategy: repository
- Included paths: .
- Excluded paths: scan-output/ generated scan artifacts
- Runtime or test status: No runtime tests or model-backed app execution performed.
- Artifacts reviewed: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/04_reconciliation/dedupe_report.md
- Scan context: Repository-wide parent-agent-only static security review. User threat context: one user on one laptop; malicious website, call text, uploads, platform responses, or model output. Threat model generated during this scan. Preflight was incomplete because multi-agent mode and worker capacity were unavailable; continued parent-only per user instruction. Runtime tests were not run.

Limitations and exclusions:
- Preflight was incomplete because active multi-agent mode and usable worker capacity were unavailable; parent-only scan continued per user instruction.
- Default-excluded test fixtures, documentation, CSS and data were not individually full-file audited.
- No real external platform responses were contacted.
- Excluded scan-output/\*\*: Generated scan artifacts must remain under the requested output directory and are not source input.

### Scan Summary

| Field | Value |
| --- | --- |
| Reportable findings | 0 |
| Severity mix | none |
| Confidence mix | none |
| Coverage | partial |
| Validation mode | Static source review; one platform-response-size candidate traced and policy-suppressed. |

Canonical artifacts: `scan-manifest.json`, `findings.json`, and `coverage.json`. This report is a deterministic projection of those files.

## Threat Model

A local, single-user voice call QA app stores calls, audio and drafts on disk and invokes Python speech processing and a local Ollama model. The user identifies malicious websites in the same browser, malicious call text, uploads, platform responses and model output as attacker-controlled. Security goals are to prevent cross-origin browser access, arbitrary file or command use, leakage of calls or .env keys, unsafe action execution and unbounded processing.

### Assets

- Imported and recorded call transcripts/audio
- Local JSON, audio and draft script state
- Bolna/Vapi API keys in .env
- Integrity of local QA/release results

### Trust Boundaries

- Browser to 127.0.0.1 HTTP server
- Untrusted uploads/transcripts/provider/model responses into Node logic
- Node to Python speech worker and Ollama
- Application to local filesystem and command-line output files

### Attacker Capabilities

- Open a malicious website in the same browser
- Supply malicious call text or upload content
- Return malicious platform or model output

### Security Objectives

- Keep browser requests bound to the intended local origin
- Prevent untrusted data from selecting paths or executable commands
- Keep provider secrets and private call data local
- Constrain model actions and untrusted processing

### Assumptions

- One user on one laptop
- Local OS compromise and arbitrary code execution by a local user are out of scope
- Provider keys and CLI invocation options are operator controlled

## Findings

### No findings

No reportable findings survived the canonical discovery, validation, and reportability gates.

## Reviewed Surfaces

| Surface | Risk Area | Outcome | Notes |
| --- | --- | --- | --- |
| Browser to loopback HTTP and CSRF | origin validation, DNS rebinding, cross-origin reads and mutations | Rejected | Host allowlist, Origin check on mutations, Sec-Fetch-Site checks on GETs; no runtime reproduction run. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| File and audio path access | path traversal and arbitrary file access | Rejected | Explicit static file map, constrained IDs and recording names. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Shell/process and Python helper | command injection and helper protocol abuse | Rejected | Fixed executables, argument arrays, generated helper file paths; no shell sink found. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Browser rendering | stored/reflected XSS and unsafe DOM sinks | Rejected | No innerHTML sink found; dynamic text uses text nodes/properties. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Uploads and speech processing | malformed input, parser abuse and resource exhaustion | Rejected | Request/audio caps, string truncation, 60 MB client-side upload cap; browser decode occurs before duration check. User-triggered local DoS not reportable under one-user context. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Bolna/Vapi import and platform responses | SSRF, secret disclosure, response resource exhaustion | Rejected | No URL control from IDs; redirects rejected and keys remain server-side. Unbounded response JSON candidate suppressed because operator-triggered local single-user DoS has self-only impact. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Model output and action guards | prompt injection, secret leakage and unsafe state changes | Rejected | Output is normalized, action allowlisted and guarded against unsupported facts/consent; no code execution sink. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Live call, tone/audio and Fix First routes | state transition and model action abuse | Rejected | Bounded turns/audio and constrained fix IDs/rules; approval requires all rows tested. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| QA/release CLI and JSON/JUnit output | CLI injection and report/XML injection | Rejected | CLI path options are operator-controlled; model-derived XML text is escaped and timing values are numeric. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |
| Delegated exhaustive review capacity | scan coverage and worker receipts | Needs follow-up | Preflight incomplete: runtime multi-agent mode/usable slots unknown. Parent-only review performed; no worker receipts. Evidence: artifacts/03_coverage/repository_coverage_ledger.md |

## Open Questions And Follow Up

- Runtime test execution was not performed; static evidence only.
- No real provider response was contacted; platform response-size policy remains unknown.
- Other default-excluded test fixtures, README, CSS and data were not individually full-file audited.
- Preflight was incomplete because runtime multi-agent mode and usable slots were unknown. Continued parent-only at user direction; no worker receipts exist.
  - Follow-up prompt: Review deferred unit delegated-worker-coverage and close its stated proof gap. Paths: .. Surfaces: delegated-coverage.
