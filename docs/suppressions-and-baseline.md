# Suppressions and baseline

Suppressions and baseline workflows are planned for v0.2/v1.0.

The v0.1 report already includes stable finding fingerprints so later releases can support:

- one-run suppression by fingerprint;
- persistent suppression files with required human-readable reasons;
- baseline reports that show only newly introduced findings.

Until then, use `--include`, `--exclude`, and threshold flags to tune local runs.
