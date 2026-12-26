# Security Review: scan2

## Scope

Repository-wide static security scan; all 17 worklist rows completed by the parent agent.

- Scan mode: repository
- Target kind: git_worktree
- Target ID: local:52eda07cd0ea01e3bac992a62f4944392b7a8bb07b8db0f6152c45069aff471b
- Revision: bb3141c
- Snapshot digest: codex-security-snapshot/v1:sha256:8e6ca26fa4dd690125a63ae7a426577aff6ebab31dbe9e5be7e97d75bb80fc41
- Inventory strategy: repository
- Included paths: .
- Excluded paths: scan-output/\*\*, .git/\*\*, node_modules/\*\*
- Runtime or test status: Disposable HTTP validation blocked by sandbox EPERM on loopback bind; no project files changed.
- Artifacts reviewed: rank_input.jsonl, deep_review_input.jsonl, work_ledger.jsonl, repository_coverage_ledger.md
- Scan context: Single-user loopback Node app; malicious website, call text, and model output are in scope.

Limitations and exclusions:
- Preflight status was incomplete because usable worker capacity could not be established; scan continued with parent agent only as requested.
- No browser-level reproduction or runtime tests were run; loopback bind was denied by the sandbox.
- Excluded scan-output/\*\*: Generated scan artifacts are not project source.
- Excluded .git/\*\*: Repository metadata is not runtime source.
- Excluded node_modules/\*\*: No dependency tree was present; vendored/generated dependencies are outside source review.

### Scan Summary

| Field | Value |
| --- | --- |
| Reportable findings | 0 |
| Severity mix | none |
| Confidence mix | none |
| Coverage | complete |
| Validation mode | Static source/control/sink tracing with focused runtime attempt. |

Canonical artifacts: `scan-manifest.json`, `findings.json`, and `coverage.json`. This report is a deterministic projection of those files.

## Threat Model

Single-user loopback browser app with macOS speech, disk JSON, and local Ollama.

### Assets

- Local call transcripts and review data
- Integrity of browser UI and local stored QA artifacts
- Laptop availability and local process boundary

### Trust Boundaries

- Malicious web origin to loopback HTTP service
- Untrusted caller text/model output to prompt/guard/UI/speech
- Application to filesystem and macOS say process
- Application to local Ollama service

### Attacker Capabilities

- Open a malicious site in the same browser
- Supply malicious call text or influence model output

### Security Objectives

- Prevent cross-site data reads and state changes
- Prevent unsafe model actions and content injection
- Prevent attacker input from reaching OS command syntax or arbitrary file paths

### Assumptions

- One user on one laptop
- No real order/payment integration exists
- Ollama is local and trusted as a separate service

## Findings

### No findings

No reportable findings survived the canonical discovery, validation, and reportability gates.

## Reviewed Surfaces

| Surface | Risk Area | Outcome | Notes |
| --- | --- | --- | --- |
| Loopback HTTP and browser-origin controls | http-boundary | Rejected | Cross-site methods and host spoofing have exact controls; explicit cross-site metadata tested in reviewed source. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| Audio synthesis and local process invocation | audio-process | Rejected | Conditional missing-header candidate policy-suppressed; fixed executable, timeout, cache; browser precondition unsupported. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| Ollama prompts and model output | prompt-model | Rejected | Prompt boundaries, output shaping and action gate reviewed; actions simulated. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| JSON persistence and path controls | filesystem | No issue found | Constrained IDs, fixed paths, and atomic rename reviewed. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| Client DOM and stored text rendering | browser-dom | No issue found | Reviewed UI uses element/text APIs and CSP. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| HTTP body parsing and mutations | api-inputs | No issue found | Bounded JSON parsing and normalized fields reviewed. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| Bundled agent prompts and scenarios | runtime-prompts | No issue found | Runtime-loaded prompts and fixture data reviewed. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
| Non-runtime tools and security tests | developer-tools | Not applicable | Tools and tests are not imported by the runtime; security test inspected as evidence. Evidence: artifacts/01_context/threat_model.md, artifacts/02_discovery/rank_input.jsonl, artifacts/02_discovery/deep_review_input.jsonl, artifacts/02_discovery/work_ledger.jsonl, artifacts/02_discovery/raw_candidates.jsonl, artifacts/02_discovery/finding_discovery_report.md, artifacts/03_coverage/repository_coverage_ledger.md, artifacts/05_findings/CS-001/candidate_ledger.jsonl, artifacts/05_findings/CS-001/validation_report.md, artifacts/05_findings/CS-001/attack_path_analysis_report.md, artifacts/05_findings/CS-001/validation_artifacts/repro.mjs, artifacts/05_findings/CS-001/validation_artifacts/repro.log |
