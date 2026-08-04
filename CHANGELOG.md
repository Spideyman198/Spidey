# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Milestones M0–M15 built up
to v1.0; each is captured below.

## [Unreleased]

### Added

- Web UI theming and workspace/settings management: a light/dark theme with an explicit
  light · dark · system preference, persisted to `localStorage` and applied to `<html>` before
  first paint (no flash of the wrong palette) from the app bundle, so the strict `script-src`
  holds; a **workspaces** screen that connects a GitHub or local-path repository, polls while
  ingestion runs, and surfaces status, file count, size, and failure reason; a **settings**
  screen with appearance, account (password change), and admin-only user administration; and a
  richer run view. Visual polish throughout.
- Frontend test coverage for the screens above — theme preference resolution and persistence,
  workspace listing/creation/re-ingest, and settings including the admin-only gating of user
  administration (24 new Vitest cases). Adds a jsdom `matchMedia` shim to the test setup.
- Blessed baseline for the deterministic replay suite (`evaluation/baselines/agent_replay.json`,
  determinism and golden-match at 1.0), now enforced by the T1 replay test.

### Changed

- Evaluation baselines are enforced wherever a suite actually runs. `memory_safety.json` and the
  new `agent_replay.json` join `retrieval.json` in being checked by the test that owns the
  suite's inputs, each guarded so a missing baseline file fails loudly instead of passing
  vacuously. `build_default_registry` documents why it is empty by construction — suites grade
  injected inputs owned by other contexts, and a context CLI never constructs the global
  composition root (docs/03 §rules). `agent_tasks.json` and `groundedness.json` remain unenforced
  pending the live-model T2 suites, and are marked as such.

### Security

- Dependency advisories cleared, restoring a green `security.yml` on `main` (red since 2026-07-27):
  **gitpython** 3.1.54 → 3.1.57 (GHSA-94p4-4cq8-9g67, HIGH — environment-variable exfiltration;
  material here because `GitPythonProvider` clones untrusted repositories), **cryptography**
  49.0.0 → 50.0.0 (CVE-2026-69247 — backs `SecretCipher` envelope encryption), and **aiohttp**
  3.14.2 → 3.14.3 (CVE-2026-69244, transitive via `kubernetes`). The `gitpython` and
  `cryptography` floors in `pyproject.toml` now name their advisories so resolution cannot fall
  back below the fix; `pip-audit --strict` against the frozen lockfile reports no known
  vulnerabilities.

### Fixed

- Content-Security-Policy `style-src 'self'` dropped every style in the SPA, which uses inline
  style props. `style-src` now allows `'unsafe-inline'`; `script-src` stays strict `'self'` with
  no `unsafe-inline` — the XSS-critical control — since inline CSS cannot execute JavaScript and
  agent output never reaches the DOM as markup. Documented in the
  [M12 security review](docs/security/m12-security-review.md).

## [1.0.0] — 2026-07-22

### Added

- Complete v1.0 architecture: requirements & threat model, C4 diagrams, 14 ADRs, bounded-context
  design, milestone plan M0–M15, and specialist designs for the MCP tool plane, retrieval, memory,
  events & replay, observability, evaluation, security, and deployment (`docs/`).
- M0 foundations: repository scaffolding, community & governance files, CI/security pipeline,
  Docker Compose stack, configuration & structured logging & telemetry kernel, FastAPI walking
  skeleton with health endpoints, Celery heartbeat, Alembic baseline, and the evaluation harness
  skeleton with tiered CI wiring.
- M1 identity, audit & sessions: Argon2id users; HS256 access tokens with rotating,
  reuse-detecting refresh tokens; RBAC (admin/developer/viewer) enforced per route; Redis
  token-bucket rate limiting and per-account lockout (fail-closed); an append-only `audit_log`
  (database-trigger enforced) with an independent-commit sink for denial evidence; session and
  message CRUD with strict owner scoping; first-run admin bootstrap CLI; and the full versioned
  REST surface under `/api/v1` with OpenAPI. Backed by 143 tests (unit, integration, attack-shaped
  security) at ~90% coverage.
- M2 workspaces & repository ingestion: `SafeFileSystem` two-layer containment (pure path policy +
  symlink/NTFS-junction resolution) as the single guarded file-access path; local-path and
  GitHub-PAT ingestion on Celery workers with durable status transitions; envelope-encrypted PAT
  storage (HKDF + AES-256-GCM); SSRF-guarded clone (HTTPS + host allow-list + private-address
  rejection); `.gitignore`-aware, binary- and size-capped file manifests with SHA-256 change
  detection; per-workspace disk quotas; and owner-scoped workspace APIs. Backed by 224 tests
  (adds SEC-FS junction/symlink/traversal, SSRF, and envelope-encryption attack suites) at ~89%
  coverage.
- M3 parsing & code index: Tree-sitter parsing for Python, JavaScript, TypeScript, Go, Java, and
  Rust via a pluggable language registry; symbol extraction (functions, classes, methods,
  interfaces/structs/enums/traits, imports) with dotted qualified names into a `symbols` index;
  a non-overlapping, header-path-aware chunker feeding M4 embedding; incremental re-indexing driven
  by the M2 SHA-256 manifest (only changed files re-parsed, deleted files removed); resource-bounded
  parsing (wall-clock timeout, size cap, depth limit); ingestion now chains code indexing; and
  owner-scoped symbol/index-status APIs. Backed by 261 tests (adds per-language extraction and
  incremental-index suites) at ~90% coverage. Runtime image now includes git for cloning.
- M4 hybrid semantic search: local, deterministic embeddings via fastembed/ONNX (dense
  `BAAI/bge-small-en-v1.5` + sparse `Qdrant/bm25`, no third-party API, baked into the image) behind
  a new `llm` context; per-workspace Qdrant collections with named dense + BM25 vectors fused
  server-side by reciprocal-rank fusion; incremental vector maintenance (stale vectors purged for
  changed/removed files, idempotent UUID5 point ids); an exact-symbol lexical boost over the semantic
  ranking; and an owner-scoped `/workspaces/{id}/search` endpoint returning full provenance. Security
  (SEC-PI): all retrieved content is wrapped in an inert, attributed data frame with forged-fence
  neutralization before any prompt use, backed by an index-time injection screen that flags `suspect`
  chunks through both the symbol store and the vector payload. Adds a golden-set retrieval quality
  gate (precision@k / recall@k / MRR with blessed baselines) run against live Qdrant in CI. Backed by
  new embedder, vector-index, search, framing, injection, and retrieval-eval suites.
- M5 knowledge graph & graph-augmented retrieval: per-language extraction of call, inheritance, and
  import references (all six languages) into a Postgres knowledge graph (`graph_nodes`/`graph_edges`,
  ADR-0003) built by name-based, workspace-scoped resolution inside the index transaction (no
  symbol/edge drift); recursive-CTE traversals — callers, callees, impact set, neighborhood — each
  bounded by a depth cap, a visited-node accumulator that terminates cycles, and a row limit; an
  owner-scoped graph API (`/workspaces/{id}/graph/{callers,callees,impact,neighborhood}`) returning
  directional relationship facts with `path:line` provenance; and feature-flagged graph-augmented
  search that expands top hits into knowledge-graph facts alongside the ranked chunks. The retrieval
  eval, re-run with the graph built, shows expansion holds ranked-hit quality at the M4 baselines
  (the milestone's eval-driven exit criterion). Backed by new graph-builder, graph-store traversal,
  graph-flow, and graph-API suites.
- M6 provider gateway, tool plane & MCP, event backbone: a first-party **LLM gateway** (ADR-0009/0012)
  — provider-neutral chat types behind a `ChatModel` seam, three adapters covering six targets
  (`anthropic`, one `openai_compatible` for OpenAI/Ollama/vLLM/Azure, `gemini`), a config-only routing
  table with fallback chains, and one middleware seam that enforces retries+backoff, per-scope token/
  cost budgets, response caching, usage metering, and redacted interaction capture for replay —
  un-bypassable because callers never hold an adapter. A **tool plane** (ADR-0010, docs/05): the
  `ToolRegistry` single choke point (RBAC, JSON-Schema validation, side-effect gating [read-only until
  M7 approvals], timeout, non-trusted-output sanitization, events), native code-search tool, the
  **Spidey MCP server** (serves the registry with REST-identical authZ), and safe **external-MCP
  consuming** with tool-set pinning + drift alarms (rug-pull defense) and description injection-screening
  (tool-poisoning defense). An **event backbone** (docs/08): versioned envelope + transactional outbox →
  Redis-Streams relay → persister/metrics consumer groups, and a cursor-resumable **SSE** run stream
  (ADR-0006). Tied together by a scripted-chat vertical slice (user → gateway → tool round-trip →
  events → SSE) proven end to end offline; live multi-provider conformance runs key-gated in CI. Adds
  the `agents` orchestrator context and migrations for the event plane and `llm_interactions`.
- M7 agent runtime: durable, resumable **runs** on an explicit **LangGraph** state machine
  (ADR-0002) — `plan → approve → execute* → finalize`, compiled with a Postgres checkpointer so a
  pause survives an API/worker restart. A structured, **human-editable plan** with a mandatory
  **approval gate**: the run drafts a plan and blocks (a durable `interrupt`) until the owner
  resumes, optionally after editing the steps. **Per-run budgets** (steps/tokens/cost) that halt a
  runaway into `needs_human` rather than spending unbounded (NFR-5), with a human-granted fresh
  window to continue. The **side-effect approval invariant** at the `ToolRegistry` choke point: a
  write/destructive tool runs only against a resolved, `approved` `Approval` scoped to that exact
  tool and run — a grant is never transferable, and reads are the only un-gated path. A run-lifecycle
  control surface (`RunService`) and owner-scoped REST endpoints (create/list/get/cancel/resume,
  plan get/edit, approvals list/resolve) over the shared SSE stream. **Deterministic replay** as the
  M7 exit criterion: a `T1`, LLM-free golden-replay suite reconstructs a run's timeline (plan,
  transcript, status, event sequence) from committed fixtures and fails on any non-determinism or
  drift. Adds `runs`/`plans`/`approvals` tables (LangGraph's own checkpoint tables are created and
  owned by the checkpointer, not Alembic) and the `psycopg[binary]` driver for it.
- M8 coder, reviewer & git integration: **diff-based edit tools** through `SafeFileSystem` —
  `workspace.read_file` and `workspace.apply_edit` (exact-match replace / create, returns the
  unified diff, `SideEffect.WRITE` so the registry denies it without a resolved human approval);
  **secret-scan on every diff** (new `platform.security.scan_for_secrets`): a credential-shaped
  hunk blocks the edit *before it touches disk* and blocks the step commit — findings report the
  kind and line, never the value. **Branch-per-run git workflow**: `GitProvider` grows local
  ensure-repo/ensure-branch/commit-all/diff ops (network-free; repository-local commit identity);
  `GitWorkflowService` isolates every run on `spidey/run-<id>`, baselines the tree, and lands each
  step as an **atomic conventional commit** — never when the scanned diff is dirty. The run graph
  becomes the docs/02 §5 flow: **coder** (tool-grounded, convention-primed; write calls become
  recorded Approval *proposals* that park the run) → edit-approval gate (durable interrupt) →
  **apply_edits** (invokes only human-granted proposals; the registry re-validates every grant) →
  **reviewer** (critiques the step's diff; **bounded critique loop** feeds the critique back to the
  coder) → **commit**. Adds `runs.base_commit` (the run's diff anchor), `GET /runs/{id}/diff`, and
  M8 events (`code_generated`, `review_completed`, `step_committed`, `commit_blocked`). Exit
  criteria proven offline against real git repos: a scoped change lands on the isolated run branch
  end to end, and a planted bad edit is caught by the reviewer and repaired by the coder's second
  pass (critique demonstrably steering the retry).
- M9 sandboxed execution — Terminal & Tester (the security-critical milestone): a new **execution**
  bounded context wrapping the most dangerous capability behind a narrow `Sandbox` port and a
  fail-closed `CommandPolicy`. **CommandPolicy** admits *argv only* (no shell — metacharacters in the
  executable are rejected), allow-lists known-safe base commands, escalates everything else to
  `needs_approval` (never fail-open), and gates network subcommands (installs) behind an explicit
  grant + egress proxy. **DockerSandbox** (ADR-0007) runs every command in a fresh, disposable
  container: network `none` by default, non-root (the workspace-owner UID), read-only rootfs + `noexec/nosuid`
  tmpfs, a single RW workspace bind mount (no host paths, no Docker socket), cgroup CPU/memory/**PID**
  caps, `cap-drop ALL` + `no-new-privileges`, wall-clock kill, and byte-capped output — a hostile
  command degrades to a typed `ExecutionResult`, never an exception. **Environment is allow-listed**
  (the sandbox inherits none of the worker's secrets) and **output is secret-scanned** before it
  leaves the boundary (B4r). **Terminal** and **Tester** services (framework detect → fixed
  allow-listed command → structured pass/fail report) run atop it, surfaced as native
  `terminal.run` (WRITE, approval-gated) and `tester.run` (READ, contained) tools plus a hardened
  digest-pinnable `sandbox/Dockerfile`. Adds execution config, `execution.command_executed` /
  `execution.tests_completed` events, and a **red-team containment suite** (`tests/security`): a
  booby-trapped repo attempting network exfiltration, a fork bomb, a host-filesystem probe, a
  runaway process, and a log flood is fully contained and audited (exit criterion).
- M10 Debugger, Documenter & PR delivery: the run graph gains a **test → debug → document → PR**
  tail (docs/02 §5). After the plan's steps commit, the **Tester** runs the suite in the sandbox;
  on failure the **Debugger** (new role) diagnoses the output and appends a fix step that rides the
  same approval-gated coder/commit path — a **bounded retry** that escalates to `needs_human`
  rather than looping forever. Passing tests flow to the **Documenter** (new role) and then a
  **durable human PR gate**: only past it does the native **GitHub PR flow** push the run branch
  (token in-memory only, never logged) and open a pull request whose body carries the plan summary
  and test evidence (`PrService` + `GitHubPrProvider`, SSRF-fixed to `api.github.com`). A **run
  report** projects the event timeline into a structured summary (plan, commits, test verdict, PR,
  outcome) at `GET /runs/{id}/report`. Adds the `agents.fix_generated` / `docs_generated` /
  `pull_request_opened` / `run_reported` events, **agent-task** and **groundedness** eval suites
  with the first committed success-rate baseline, and an offline exit-criterion test proving
  **fix → tests → approval → PR** end to end.
- M11 long-term memory: a typed, attributed memory system with one hard invariant — **a memory is a
  fact, never an instruction** (docs/07). Five kinds (repository / semantic / procedural / episodic /
  evaluation) behind one schema, scoped by `workspace_id` / `user_id` as a hard recall boundary.
  Every write passes a **write gate** (injection/imperative rejection, PII+secret scrub *before*
  storage, scope validation — `semantic` carries no workspace scope — and dedupe), so an agent (or
  repo content that reached one) cannot persist an imperative that survives across sessions. Only
  **end-of-run distillation** and an explicit user "remember this" write; agents never write mid-run.
  **Recall** feeds the planner scope-filtered, semantically-ranked memories as *inert attributed
  data* ("previously observed, confidence 0.8"), double-filtered by scope (store pool + vector
  search). Confidence **reinforces on success and decays on failure**, so poisoned or stale memories
  die from evidence. A `memories` table + Qdrant `memories` collection, owner-scoped management API
  (`GET`/`POST`/`DELETE /memories`) where **delete removes the record and the vector** (FR-5.3), and
  a **memory-poisoning safety suite**: a corpus of imperatives, injections, secrets, and cross-scope
  leaks is fully contained by the gate (containment baseline 1.0). Cross-session benefit, deletion,
  and poison-containment are each proven offline.
- M12 web UI & live agent dashboard: a **React + TypeScript SPA** (Vite, strict TS) that drives every
  M7–M11 flow — auth, a runs list with one-click run creation, a **run view** (plan board, live
  event timeline over SSE, approval inbox, unified diff viewer), a **live dashboard** (active runs
  with tokens/cost/tool-call/test tiles), a **replay** view, and a **memory manager** (inspect,
  teach, delete). The live dashboard and the replay timeline are **both projections of one pure SSE
  event reducer** (unit-tested), so "what happened" is identical live or replayed. SSE is consumed
  via a fetch stream so the JWT rides the `Authorization` header, never the URL; agent output is
  rendered as **text/code only** (never HTML). Ships a strict **CSP** (no `unsafe-inline`), a
  frontend CI job (typecheck · ESLint · Vitest · build · dependency audit), and a Playwright e2e
  scaffold (runs against the fixture-LLM stack in CI). Backend and frontend gates are both green.
- M13 retrieval v2 & performance (eval-gated): a **cross-encoder reranker** as the precision stage
  over the first-stage (dense + sparse RRF) recall pool, and **extractive context compression** that
  trims hits to their query-relevant window under a character budget. Both are **pure-domain**
  (`rerank_hits`, `compress_hits`) and feature-flagged; the ONNX cross-encoder adapter lives in
  `llm` beside the embedders (so `codeintel` stays free of model loading) and is **hash-pinned** —
  a mismatched model artifact fails closed. A model-free lexical reranker is the deterministic
  default. A **rerank ablation suite** grades reranked vs first-stage ordering on **NDCG@k**/**MRR**
  and passes only when reranking does not regress — the genuine adopt/reject gate. Compression
  re-anchors each hit's `path:lines` provenance to the kept window. A **profiling harness**
  (`scripts/profile_retrieval.py`) measures the added CPU stages at **< 3 ms p95** combined, so the
  v2 features are negligible against the NFR-2 search budget. Reports: the
  [ablation/adopt decision](docs/perf/m13-retrieval-v2-eval.md) and the
  [performance & NFR-2 verification](docs/perf/m13-retrieval-perf.md).
- M14 Kubernetes/Helm & ops readiness: a **Kubernetes Jobs sandbox adapter** behind the existing
  `Sandbox` port (ADR-0014) — untrusted code runs as one hardened Job in a PSS-`restricted`,
  deny-all, **tokenless**, non-retrying (`backoffLimit 0`), deadline-bounded namespace, with the
  workspace mounted as a PVC subPath and paths outside the root rejected — **no Docker socket, no
  DinD, ever**. The manifest builder is pure and unit-tested; a mismatched/broken API degrades to
  "sandbox unavailable", never a crash. A **Helm chart** (`deploy/helm/spidey`) deploys the API
  (HPA), per-queue workers (**KEDA** on Redis queue depth), the beat scheduler, an Alembic
  **pre-upgrade migration hook**, SSE-aware ingress + cert-manager, **deny-by-default
  NetworkPolicies**, the locked-down exec namespace + least-privilege RBAC, and External-Secrets /
  SOPS wiring (no plaintext secrets). A **Conftest policy** fails the build on any privileged, root,
  writable-rootfs, or unpinned-image container. Ships five ops **runbooks** (deploy, backup/restore,
  key rotation, incident response, cost kill-switch), Grafana **dashboards** (cost, agent-ops,
  sandbox-security) + Prometheus **alert rules**, and a **load-test** harness
  (`scripts/loadtest.py`). Validated locally with helm 3.16 (lint + template) and conftest 0.56
  (252 checks); the kind install + `helm test` smoke is a dispatchable CI job.
- M15 security hardening, supply chain & v1.0: a **SEC-\* verification matrix** mapping every one of
  the 13 security requirements to its control and the test(s) that prove it, all green in CI; a
  **dependency-license gate** (`scripts/check_licenses.py` — allow-list of permissive + weak
  copyleft, deny GPL/AGPL/SSPL, fail-closed on unknowns; 186 backend deps pass) plus a frontend
  `license-checker` step; **CodeQL** extended to javascript-typescript (closing the frontend gap);
  a final **threat-model review** with an eight-item [residual-risk register](docs/security/threat-model-residual-risk.md)
  (no blocking risk); a **success-criteria evidence** record (end-to-end delivery, booby-trapped-repo
  containment, eval-harness-in-CI); and a signed **release checklist**. The release flow (SBOM +
  Cosign keyless signing, owner-published draft) is confirmed. Version bumped to **1.0.0**.
  Reports: [SEC-\* matrix](docs/security/sec-verification-matrix.md),
  [license policy](docs/security/license-policy.md),
  [success criteria](docs/security/success-criteria.md),
  [release checklist](docs/security/release-checklist.md).
