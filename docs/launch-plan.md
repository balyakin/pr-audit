# Launch plan

Positioning:

> pr-audit finds risky changes in huge AI-assisted pull requests.

Show HN draft:

```text
Show HN: pr-audit - find risky changes in huge AI-assisted PRs

I built a local-first CLI that reads a PR diff and produces a risk-ordered review report.
It focuses on deterministic signals: weakened tests, new unsafe code, type suppressions,
secret-like values, binary/config/dependency changes, and stable finding fingerprints.

No SaaS, no telemetry, no code execution. The demo runs with:

npx pr-audit demo
```

Social draft:

```text
Large AI-assisted PRs are hard to review because the important risk is often hidden in tiny lines.

pr-audit is a local CLI that turns a diff into a risk-ordered review report:
- weakened tests
- Rust unsafe
- TS any / @ts-ignore
- secret-like values
- config/dependency risk signals

npx pr-audit demo
```

Ethics:

- No fake stars.
- No paid stars.
- No spam.
- No automated comments on unrelated PRs.
- Ask for feedback only where it is relevant and personal.
