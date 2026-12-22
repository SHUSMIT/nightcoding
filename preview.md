# Project Preview

- [Local application](http://127.0.0.1:5173/) — Interactive railway map and station explorer.
- [Public GitHub repository](https://github.com/SHUSMIT/nightcoding) — Project source and history.
- [README](./README.md) — Project overview, agent roles, and local setup.
- [SonarQube Cloud](https://sonarcloud.io/dashboard?id=SHUSMIT_nightcoding&branch=main) — Main-branch quality-gate status.
- [GitHub Actions checks](https://github.com/SHUSMIT/nightcoding/actions/workflows/checks.yml) — CI build and Sonar quality-gate results.
- [Agent run log](./runs/events.jsonl) — Append-only audit, review, and checkpoint-recovery events.
- [Night Watch workflow](./src/nightwatch.mjs) — Agent workflow and checkpoint implementation.
- [Recovery tests](./tests/nightwatch.test.mjs) — Restart and completed-step recovery coverage.
- [Omega audit specification](./omega/audit-dependencies.spec.json) — Dependency-audit agent instructions.
- [Omega review specification](./omega/review-dependencies.spec.json) — Independent review agent instructions.
- [Station board implementation](./src/ui/StationPanel.tsx) — Station-board interactions.
- [Station board feature tests](./tests/features.mjs) — Browser coverage for station-board behavior.
- [Operations guide](./docs/OPERATIONS.md) — Agent and Sonar configuration details.
