# Configuration

Persistent config files are planned for v0.2. In v0.1, use CLI flags:

```bash
npx pr-audit analyze --diff changes.diff --intent migration --include "src/**" --exclude "dist/**"
npx pr-audit analyze --diff changes.diff --fail-on high --max-risk-score 70
```

Reserved options such as `--config`, `--strict-config`, `--baseline`, and `--suppress` intentionally return exit code `2` with `not supported in this version`.

The default built-in exclusions are:

- `node_modules/**`
- `dist/**`
- `coverage/**`
- `.git/**`
