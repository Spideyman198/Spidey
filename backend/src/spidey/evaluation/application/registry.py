"""Suite registry: the composition point where benchmark suites plug in."""

from __future__ import annotations

from typing import TYPE_CHECKING

from spidey.platform.errors import ConflictError

if TYPE_CHECKING:
    from spidey.evaluation.domain import EvalSuite, Tier


class SuiteRegistry:
    """Named, tier-tagged suite collection. Names are unique by contract."""

    def __init__(self) -> None:
        self._suites: dict[str, EvalSuite] = {}

    def register(self, suite: EvalSuite) -> None:
        if suite.name in self._suites:
            msg = f"evaluation suite {suite.name!r} is already registered"
            raise ConflictError(msg, suite=suite.name)
        self._suites[suite.name] = suite

    def suites_for(self, tier: Tier) -> list[EvalSuite]:
        """Suites executed at ``tier`` — cumulative over lower tiers, name-ordered."""
        selected = [suite for suite in self._suites.values() if tier.includes(suite.tier)]
        return sorted(selected, key=lambda suite: suite.name)

    def __len__(self) -> int:
        return len(self._suites)


def build_default_registry() -> SuiteRegistry:
    """Assemble the suite set this context can build on its own.

    Empty by construction, and that is the design rather than a gap. Every suite
    is a grader over injected inputs — a retriever callable, a replay driver,
    gate decisions — and those inputs belong to *other* contexts (codeintel,
    agents, memory). A context CLI never constructs the global composition root,
    because that would couple evaluation to every other context and break the
    bounded-context independence contract (docs/03 §rules). So each suite is
    composed and registered by the caller that already owns its inputs:

    - ``agent_replay`` (T1) — ``tests/unit/agents/test_replay_eval.py``
    - ``retrieval`` — ``tests/integration/test_retrieval_eval.py`` (live Qdrant)
    - ``memory_safety`` — ``tests/security/test_memory_poisoning.py``

    Each of those checks the blessed baselines itself, so the deterministic
    gates run in the pytest job. This builder is the seam for live-tier (T2/T3)
    suites the evaluation context can drive unaided; see docs/10 §4.
    """
    return SuiteRegistry()
