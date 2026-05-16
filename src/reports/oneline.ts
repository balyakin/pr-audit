import type { AuditReport } from "../types";

export function renderOnelineReport(report: AuditReport): string {
  const topFile = report.summary.reviewOrder[0]?.file ?? "none";
  const unsafe = report.findings.filter((finding) => finding.ruleId.startsWith("unsafe/")).length;
  const testsWeakened = report.findings.filter(
    (finding) => finding.ruleId === "test-mutation/assertion-removed" || finding.ruleId === "test-mutation/assertion-weakened"
  ).length;
  return `Risk ${report.summary.riskScore}/100 | critical: ${report.summary.findingsBySeverity.critical} | high: ${report.summary.findingsBySeverity.high} | medium: ${report.summary.findingsBySeverity.medium} | unsafe: ${unsafe} | tests weakened: ${testsWeakened} | top file: ${topFile}\n`;
}
