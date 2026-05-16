# GitHub Actions

Minimal workflow:

```yaml
name: PR Audit

on:
  pull_request:

permissions:
  contents: read
  pull-requests: read

jobs:
  pr-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx pr-audit analyze --base origin/main --head HEAD --ci --format markdown --output pr-audit.md --fail-on high
      - run: cat pr-audit.md >> "$GITHUB_STEP_SUMMARY"
```

In v0.1, `--ci` means noninteractive output and threshold-aware exit codes. GitHub annotations and SARIF upload are planned for v0.2.
