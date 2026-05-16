import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyze } from "../src/core/analyze";
import { PrAuditError } from "../src/core/errors";
import { createLogger } from "../src/utils/logger";

const quietLogger = createLogger({ quiet: true });

describe("analyze", () => {
  beforeEach(() => {
    vi.stubEnv("PR_AUDIT_NOW", "2026-05-16T12:00:00.000Z");
  });

  it("finds weakened test assertions", async () => {
    const result = await analyze({ diff: "tests/fixtures/test-mutation-basic.diff", format: "json" }, quietLogger);
    expect(result.report.findings.some((finding) => finding.ruleId === "test-mutation/assertion-weakened")).toBe(true);
    expect(result.report.findings.some((finding) => finding.ruleId === "test-mutation/assertion-removed")).toBe(true);
    expect(result.report.summary.riskScore).toBeGreaterThan(0);
    expect(result.report.generatedAt).toBe("2026-05-16T12:00:00.000Z");
  });

  it("finds Rust unsafe additions", async () => {
    const result = await analyze({ diff: "tests/fixtures/rust-unsafe-added.diff", format: "json" }, quietLogger);
    const finding = result.report.findings.find((candidate) => candidate.ruleId === "unsafe/rust-unsafe-added");
    expect(finding?.severity).toBe("high");
    expect(finding?.file).toBe("src/lib.rs");
  });

  it("redacts secret-like evidence", async () => {
    const result = await analyze({ diff: "tests/fixtures/secret-added.diff", format: "markdown" }, quietLogger);
    expect(result.report.findings.some((finding) => finding.ruleId === "security/secret-added")).toBe(true);
    expect(result.rendered).not.toContain("abcdefghijklmnopqrstuvwxyz123456");
    expect(result.rendered).toContain("ghp_********3456");
  });

  it("returns threshold exit code when fail-on matches", async () => {
    const result = await analyze({ diff: "tests/fixtures/rust-unsafe-added.diff", format: "json", failOn: "high" }, quietLogger);
    expect(result.exitCode).toBe(1);
  });

  it("rejects info as a fail-on threshold", async () => {
    await expect(analyze({ diff: "tests/fixtures/rust-unsafe-added.diff", format: "json", failOn: "info" }, quietLogger)).rejects.toMatchObject({
      exitCode: 2,
      message: expect.stringContaining("Expected one of: low, medium, high, critical")
    });
  });

  it("writes reports when output is provided", async () => {
    const output = "tests/tmp/test-output.json";
    const result = await analyze({ diff: "tests/fixtures/rust-unsafe-added.diff", format: "json", output }, quietLogger);
    const saved = await readFile(output, "utf8");
    expect(saved).toContain("\"schemaVersion\": \"0.1.0\"");
    expect(result.outputPath).toMatch(/tests\/tmp\/test-output\.json$/);
  });

  it("handles empty diffs as a successful zero-risk report", async () => {
    const result = await analyze({ diff: "tests/fixtures/empty.diff", format: "json" }, quietLogger);
    expect(result.report.summary.riskScore).toBe(0);
    expect(result.report.summary.findingsTotal).toBe(0);
    expect(result.exitCode).toBe(0);
  });

  it("keeps binary-only diffs in summary and limitations", async () => {
    const result = await analyze({ diff: "tests/fixtures/binary-only.diff", format: "json" }, quietLogger);
    expect(result.report.summary.binaryFilesChanged).toBe(1);
    expect(result.report.limitations.some((limitation) => limitation.includes("Binary files are counted"))).toBe(true);
  });

  it("maps malformed diffs to input errors and partial reports with exitCode 3", async () => {
    const result = await analyze({ diff: "tests/fixtures/malformed.diff", format: "json" }, quietLogger);
    expect(result.exitCode).toBe(3);
    expect(result.report.limitations.some((l) => l.includes("Partial diff limitation"))).toBe(true);
  });

  it("rejects unsupported report formats as argument errors", async () => {
    await expect(analyze({ diff: "tests/fixtures/rust-unsafe-added.diff", format: "sarif" }, quietLogger)).rejects.toMatchObject({
      exitCode: 2
    });
  });

  it("keeps fingerprints stable across line shifts", async () => {
    const first = await analyze({ diff: "tests/fixtures/test-mutation-basic.diff", format: "json" }, quietLogger);
    const shifted = await analyze({ diff: "tests/fixtures/test-mutation-shifted.diff", format: "json" }, quietLogger);
    const firstFingerprint = first.report.findings.find((finding) => finding.ruleId === "test-mutation/assertion-removed")?.fingerprint;
    const shiftedFingerprint = shifted.report.findings.find((finding) => finding.ruleId === "test-mutation/assertion-removed")?.fingerprint;
    expect(shiftedFingerprint).toBe(firstFingerprint);
  });

  it("does not create cartesian weakened assertion pairs", async () => {
    const result = await analyze({ diff: "tests/fixtures/test-mutation-multiple.diff", format: "json" }, quietLogger);
    const weakened = result.report.findings.filter((finding) => finding.ruleId === "test-mutation/assertion-weakened");
    expect(weakened).toHaveLength(1);
  });

  it("throws typed argument errors", async () => {
    await expect(analyze({ diff: "tests/fixtures/rust-unsafe-added.diff", format: "json", config: "pr-audit.config.json" }, quietLogger)).rejects.toBeInstanceOf(
      PrAuditError
    );
  });

  it("treats invalid repo/pr values as argument errors", async () => {
    await expect(analyze({ repo: "owner-only", pr: "1", format: "json" }, quietLogger)).rejects.toMatchObject({
      exitCode: 2
    });
    await expect(analyze({ repo: "owner/repo", pr: "not-a-number", format: "json" }, quietLogger)).rejects.toMatchObject({
      exitCode: 2
    });
  });

  it("avoids comment and string false positives for unsafe rules", async () => {
    const email = await analyze({ diff: "tests/fixtures/ts-ignore-email.diff", format: "json" }, quietLogger);
    const comment = await analyze({ diff: "tests/fixtures/comment-false-positive.diff", format: "json" }, quietLogger);
    const strings = await analyze({ diff: "tests/fixtures/unsafe-string-false-positive.diff", format: "json" }, quietLogger);
    expect(email.report.findings.some((finding) => finding.ruleId === "unsafe/typescript-ignore-added")).toBe(false);
    expect(comment.report.findings.some((finding) => finding.ruleId === "unsafe/rust-unsafe-added")).toBe(false);
    expect(strings.report.findings.some((finding) => finding.ruleId.startsWith("unsafe/"))).toBe(false);
  });

  it("detects aliased Go unsafe imports", async () => {
    const result = await analyze({ diff: "tests/fixtures/go-unsafe-imports.diff", format: "json" }, quietLogger);
    expect(result.report.findings.some((finding) => finding.ruleId === "unsafe/go-unsafe-added")).toBe(true);
    expect(result.report.findings.filter((finding) => finding.ruleId === "unsafe/go-unsafe-added")).toHaveLength(2);
  });

  it("oneline counts only assertion-removed and assertion-weakened as tests weakened", async () => {
    const result = await analyze({ diff: "tests/fixtures/test-mutation-basic.diff", format: "oneline" }, quietLogger);
    // The fixture has assertion-removed and assertion-weakened findings.
    // test-mutation/skip-added, todo-added, sleep-added must NOT inflate the counter.
    const match = result.rendered.match(/tests weakened: (\d+)/);
    expect(match).not.toBeNull();
    const count = Number(match?.[1]);
    const expectedCount = result.report.findings.filter(
      (f) => f.ruleId === "test-mutation/assertion-removed" || f.ruleId === "test-mutation/assertion-weakened"
    ).length;
    expect(count).toBe(expectedCount);
  });

  it("score breakdown section in markdown has deterministic key order", async () => {
    const result = await analyze({ diff: "tests/fixtures/test-mutation-basic.diff", format: "markdown" }, quietLogger);
    const breakdownSection = result.rendered.slice(result.rendered.indexOf("## Score breakdown"));
    const keys = [...breakdownSection.matchAll(/^- ([^:]+):/gm)].map((m) => m[1]?.trim());
    const expectedOrder = [
      "Base Diff Score",
      "Severity Score",
      "Correlated Risk Score",
      "Critical File Score",
      "Test Weakening Score",
      "Unsafe Score",
      "Api Change Score",
      "Security Score",
      "Generated Code Discount"
    ];
    expect(keys.slice(0, expectedOrder.length)).toEqual(expectedOrder);
  });
});
