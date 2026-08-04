# Blessed baselines

One `<suite>.json` per suite: `{"<metric>": {"min": <float>}}`. A run fails when a metric drops
below its minimum.

Baselines are enforced wherever the suite runs, by the caller that owns the suite's inputs — the
evaluation context grades, it does not drive (see `build_default_registry`):

| Baseline | Enforced by | Needs |
| --- | --- | --- |
| `agent_replay.json` | `backend/tests/unit/agents/test_replay_eval.py` | nothing — deterministic, LLM-free |
| `retrieval.json` | `backend/tests/integration/test_retrieval_eval.py` | live Qdrant |
| `memory_safety.json` | `backend/tests/security/test_memory_poisoning.py` | nothing — the write gate is pure |
| `agent_tasks.json`, `groundedness.json` | *not yet enforced* | live-model T2 suites (docs/10 §4) |

The eval CLI (`python -m spidey.evaluation run --check-baselines`) applies the same check to
whatever suites are registered for the tier it runs.

Baselines change **only** via reviewed re-bless commits with justification in the PR description
(docs/10 §4). CI never updates this directory automatically.
