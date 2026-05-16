# Getting started

Install is optional for most users:

```bash
npx pr-audit demo
npx pr-audit analyze --diff ./changes.diff
```

For local development:

```bash
corepack enable
pnpm install
pnpm run build
node dist/index.js analyze --diff examples/diffs/demo.diff
```

Use `--format markdown --output pr-audit.md` when the report should be attached to a PR, issue, or CI summary.
