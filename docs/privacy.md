# Privacy

`pr-audit` is local-first.

- No telemetry in v0.1.
- No project code is sent anywhere during local diff or git analysis.
- Public GitHub PR mode downloads the selected PR diff only.
- `--offline` disables network input.
- The tool does not run project build, test, install, or package scripts.
- Secret-like values in evidence are redacted before report rendering.

Allowed external processes in the core path are read-only git commands for diff retrieval.
