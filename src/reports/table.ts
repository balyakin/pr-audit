import type { AuditReport, Finding } from "../types";

export function renderTableReport(report: AuditReport): string {
  const lines: string[] = [];
  lines.push(`pr-audit report`);
  lines.push(`Risk score: ${report.summary.riskScore}/100`);
  lines.push(
    `Files: ${report.summary.filesChanged} | +${report.summary.linesAdded} -${report.summary.linesDeleted} | Findings: ${report.summary.findingsTotal}`
  );
  lines.push(
    `Severity: critical ${report.summary.findingsBySeverity.critical}, high ${report.summary.findingsBySeverity.high}, medium ${report.summary.findingsBySeverity.medium}, low ${report.summary.findingsBySeverity.low}, info ${report.summary.findingsBySeverity.info}`
  );
  if (report.summary.topRisks.length > 0) {
    lines.push("");
    lines.push("Top risks:");
    report.summary.topRisks.forEach((risk, index) => lines.push(`${index + 1}. ${risk}`));
  }
  if (report.summary.reviewOrder.length > 0) {
    lines.push("");
    lines.push("Suggested review order:");
    report.summary.reviewOrder.slice(0, 5).forEach((target, index) => {
      lines.push(`${index + 1}. ${target.file} | risk ${target.score} | findings ${target.findings}`);
    });
  }
  lines.push("");
  lines.push("Findings:");
  if (report.findings.length === 0) {
    lines.push("  none");
  } else {
    report.findings.slice(0, 25).forEach((finding) => lines.push(formatFinding(finding)));
    if (report.findings.length > 25) {
      lines.push(`  ... ${report.findings.length - 25} more findings omitted from table output`);
    }
  }
  if (report.limitations.length > 0) {
    lines.push("");
    lines.push("Limitations:");
    report.limitations.forEach((limitation) => lines.push(`  - ${limitation}`));
  }
  return `${lines.join("\n")}\n`;
}

function formatFinding(finding: Finding): string {
  const location = finding.startLine ? `${finding.file}:${finding.startLine}` : finding.file;
  return `  [${finding.severity.toUpperCase()}] ${location} ${finding.ruleId} - ${finding.title}`;
}
