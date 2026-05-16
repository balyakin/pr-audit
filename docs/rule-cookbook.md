# Rule cookbook

Good `pr-audit` rules should:

- Use deterministic input only.
- Prefer changed hunks over full-file parsing when possible.
- Include concise evidence and a concrete recommendation.
- Avoid printing full credentials or environment values.
- Keep false positives reviewable by assigning confidence.
- Sort findings deterministically by severity, file, line, rule ID, and fingerprint.

The first custom-rule API will arrive after config and suppressions are stable.
