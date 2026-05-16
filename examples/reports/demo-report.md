# pr-audit report

## Summary

- Risk score: 100 / 100
- Files changed: 5
- Binary files changed: 1
- Lines added: 16
- Lines deleted: 3
- Findings: 10
  - Critical: 0
  - High: 6
  - Medium: 4
  - Low: 0
  - Info: 0

## Score breakdown

- Base Diff Score: +0
- Severity Score: +50
- Correlated Risk Score: +10
- Critical File Score: +15
- Test Weakening Score: +10
- Unsafe Score: +15
- Api Change Score: +0
- Security Score: +0
- Generated Code Discount: +0

## Top risks

1. Removed assertion in test file in 2 places
2. Assertion appears weakened in 1 place
3. Rust unsafe added in 1 place
4. Skipped test added in 1 place
5. TypeScript check suppression added in 1 place

## Suggested review order

1. `tests/runtime/session.test.ts` - risk 92, 6 findings, high: Removed assertion in test file; high: Assertion appears weakened
2. `src/public-api.ts` - risk 26, 2 findings, high: TypeScript check suppression added; medium: TypeScript any added
3. `src/runtime/session.rs` - risk 26, 2 findings, high: Rust unsafe added; medium: Rust unwrap/expect added
4. `.github/workflows/ci.yml` - risk 6, 0 findings, configuration changed

## Limitations

- Binary files are counted but not analyzed by content rules: assets/logo.png.

## Findings

### HIGH: TypeScript check suppression added

- Rule: `unsafe/typescript-ignore-added`
- File: `src/public-api.ts:6`
- Confidence: medium
- Fingerprint: `e1e76736845ad8774faf`
- Message: A TypeScript diagnostic suppression was added.
- Evidence:
  - Added line 6 (new): `// @ts-ignore migration compatibility shim`
- Recommendation: Require a precise explanation and prefer a type-level fix over suppressing diagnostics.

### HIGH: Rust unsafe added

- Rule: `unsafe/rust-unsafe-added`
- File: `src/runtime/session.rs:24`
- Confidence: medium
- Fingerprint: `1767499cf80c7f63afb7`
- Message: Rust unsafe was added. This bypasses compiler safety guarantees and should be reviewed closely.
- Evidence:
  - Added line 24 (new): `    unsafe {`
- Recommendation: Require a safety invariant comment and focused review of pointer/lifetime assumptions.

### HIGH: Removed assertion in test file

- Rule: `test-mutation/assertion-removed`
- File: `tests/runtime/session.test.ts:8`
- Confidence: medium
- Fingerprint: `d8ce00f4d784b5f86ac7`
- Message: An assertion was removed from a test file. Review whether this weakens the regression signal.
- Group: `group:tests/runtime/session.test.ts:8`
- Evidence:
  - Removed line 10 (old): `    expect(result.body.expiresAt).toStrictEqual(nextHour)`
- Recommendation: Verify why the assertion was removed and ask for an explanation or replacement coverage in the PR.

### HIGH: Removed assertion in test file

- Rule: `test-mutation/assertion-removed`
- File: `tests/runtime/session.test.ts:8`
- Confidence: medium
- Fingerprint: `e006f322e3d7f97f0ccb`
- Message: An assertion was removed from a test file. Review whether this weakens the regression signal.
- Group: `group:tests/runtime/session.test.ts:8`
- Evidence:
  - Removed line 9 (old): `    expect(result.status).toBe(200)`
- Recommendation: Verify why the assertion was removed and ask for an explanation or replacement coverage in the PR.

### HIGH: Assertion appears weakened

- Rule: `test-mutation/assertion-weakened`
- File: `tests/runtime/session.test.ts:9`
- Confidence: medium
- Fingerprint: `bc5d2a88a2becbd2ac9f`
- Message: A test assertion may have been weakened: exact matcher replaced by truthiness matcher.
- Group: `group:tests/runtime/session.test.ts:9`
- Evidence:
  - Removed line 9 (old): `    expect(result.status).toBe(200)`
  - Added line 9 (new): `    expect(result).toBeDefined()`
- Recommendation: Verify that the weaker assertion still protects the behavior that matters.

### HIGH: Skipped test added

- Rule: `test-mutation/skip-added`
- File: `tests/runtime/session.test.ts:13`
- Confidence: medium
- Fingerprint: `92ca5607a8a04f197ed0`
- Message: A skipped test was added. Skips in large PRs can hide failing behavior.
- Evidence:
  - Added line 13 (new): `  it.skip("rejects expired refresh tokens", async () => {})`
- Recommendation: Require a clear reason for the skip and a follow-up plan, or keep the test active.

### MEDIUM: TypeScript any added

- Rule: `unsafe/typescript-any-added`
- File: `src/public-api.ts:3`
- Confidence: medium
- Fingerprint: `f96254af50318390694a`
- Message: An `any` type was added. This can hide type errors, especially in public API surfaces.
- Evidence:
  - Added line 3 (new): `  expiresAt: any`
- Recommendation: Prefer a specific type, `unknown` plus validation, or a narrow generic constraint.

### MEDIUM: Rust unwrap/expect added

- Rule: `unsafe/rust-unwrap-expect-added`
- File: `src/runtime/session.rs:31`
- Confidence: medium
- Fingerprint: `1f9361ce26886a522d10`
- Message: A panic-prone unwrap()/expect() call was added to production Rust code.
- Evidence:
  - Added line 31 (new): `    parse_session(input).unwrap()`
- Recommendation: Check whether the error path should be handled explicitly or documented as impossible.

### MEDIUM: Changed assertion expectation

- Rule: `test-mutation/expectation-changed`
- File: `tests/runtime/session.test.ts:9`
- Confidence: medium
- Fingerprint: `fb485d51a9d72f8b6838`
- Message: A test assertion changed in the same hunk. Confirm the expected value changed for a valid product reason.
- Group: `group:tests/runtime/session.test.ts:9`
- Evidence:
  - Removed line 9 (old): `    expect(result.status).toBe(200)`
  - Added line 9 (new): `    expect(result).toBeDefined()`
- Recommendation: Check whether production behavior changed accordingly and whether the new expectation is intentionally weaker.

### MEDIUM: Sleep added to test

- Rule: `test-mutation/sleep-added`
- File: `tests/runtime/session.test.ts:10`
- Confidence: medium
- Fingerprint: `71eff1f83c083335d0a6`
- Message: A sleep or timer was added to a test, which can make failures slower and less deterministic.
- Evidence:
  - Added line 10 (new): `    await delay(1000)`
- Recommendation: Prefer deterministic synchronization or explicit fake timers over sleeps.


---
Generated by pr-audit 0.1.0 at 2026-05-16T14:04:40.919Z.
