import type { AuditSummary, Finding, FindingGroup, Intent, ReviewTarget, ScoreBreakdown, Severity } from "../types";
import type { ParsedDiff } from "../diff/model";
import { maxSeverity, SEVERITY_WEIGHTS, severityRank } from "./severity";

export interface ScoreInput {
  diff: ParsedDiff;
  findings: Finding[];
  groups: FindingGroup[];
  intent?: Intent;
}

export function calculateSummary(input: ScoreInput): AuditSummary {
  const linesAdded = input.diff.files.reduce((sum, file) => sum + file.additions, 0);
  const linesDeleted = input.diff.files.reduce((sum, file) => sum + file.deletions, 0);
  const binaryFilesChanged = input.diff.files.filter((file) => file.binary).length;
  const scoreBreakdown = calculateScoreBreakdown(input.diff, input.findings, input.groups, input.intent ?? "unknown");
  const riskScore = calculateRiskScore(scoreBreakdown);

  return {
    riskScore,
    filesChanged: input.diff.files.length,
    binaryFilesChanged,
    linesAdded,
    linesDeleted,
    findingsTotal: input.findings.length,
    findingsBySeverity: countFindingsBySeverity(input.findings),
    topRisks: calculateTopRisks(input.findings),
    reviewOrder: calculateReviewOrder(input.diff, input.findings),
    scoreBreakdown
  };
}

export function calculateScoreBreakdown(diff: ParsedDiff, findings: Finding[], groups: FindingGroup[], intent: Intent = "unknown"): ScoreBreakdown {
  const linesAdded = diff.files.reduce((sum, file) => sum + file.additions, 0);
  const linesDeleted = diff.files.reduce((sum, file) => sum + file.deletions, 0);
  const changedLines = linesAdded + linesDeleted;
  const filesChanged = diff.files.length;
  const packagesTouched = 1;

  const changedLinesScore = Math.min(12, Math.floor(changedLines / 500) * 2);
  const changedFilesScore = Math.min(6, Math.floor(filesChanged / 25));
  const packageSpanScore = Math.min(4, Math.max(0, packagesTouched - 1));
  const baseDiffScore = Math.min(20, changedLinesScore + changedFilesScore + packageSpanScore);

  const severityScore = Math.min(50, calculateSeverityScore(findings, groups));
  const dependencyTouched = diff.files.some((file) => file.classification.categories.includes("dependency"));
  const configTouched = diff.files.some((file) => file.classification.categories.includes("config"));
  const ciSecurityConfigTouched = diff.files.some((file) => /(^|\/)\.github\//.test(file.path) || /(^|\/)(Dockerfile|docker-compose\.ya?ml)$/i.test(file.path));
  const intentConfigPenalty = (intent === "refactor" || intent === "migration") && (dependencyTouched || configTouched) ? 5 : 0;
  const criticalFileScore = (dependencyTouched ? 5 : 0) + (ciSecurityConfigTouched ? 10 : 0) + intentConfigPenalty;

  const testWeakeningScore = findings.some((finding) => finding.ruleId === "test-mutation/assertion-removed" || finding.ruleId === "test-mutation/assertion-weakened") ? 10 : 0;
  const unsafeScore = findings.some((finding) => finding.ruleId.startsWith("unsafe/") && isProductionFinding(diff, finding)) ? 15 : 0;
  const apiChangeScore = findings.some((finding) => finding.ruleId.startsWith("api/")) ? 10 : 0;
  const securityScore = findings.some((finding) => finding.ruleId.startsWith("security/") || finding.ruleId === "hygiene/merge-conflict-marker") ? 20 : 0;

  const correlatedRiskScore = calculateCorrelatedRiskScore(changedLines, findings);
  const generatedCodeDiscount = calculateGeneratedDiscount(diff);

  return {
    baseDiffScore,
    severityScore,
    correlatedRiskScore,
    criticalFileScore,
    testWeakeningScore,
    unsafeScore,
    apiChangeScore,
    securityScore,
    generatedCodeDiscount
  };
}

function calculateSeverityScore(findings: Finding[], groups: FindingGroup[]): number {
  const groupedFingerprints = new Set(groups.flatMap((group) => group.findingFingerprints));
  const byFingerprint = new Map(findings.map((finding) => [finding.fingerprint, finding]));
  let score = 0;

  for (const group of groups) {
    const groupFindings = group.findingFingerprints.map((fingerprint) => byFingerprint.get(fingerprint)).filter(Boolean) as Finding[];
    const weights = groupFindings.map((finding) => SEVERITY_WEIGHTS[finding.severity]).sort((left, right) => right - left);
    const top = weights[0] ?? 0;
    const rest = weights.slice(1).reduce((sum, value) => sum + value, 0);
    score += top + rest * 0.5;
  }

  for (const finding of findings) {
    if (!groupedFingerprints.has(finding.fingerprint)) {
      score += SEVERITY_WEIGHTS[finding.severity];
    }
  }

  return Math.round(score);
}

function calculateCorrelatedRiskScore(changedLines: number, findings: Finding[]): number {
  let score = changedLines > 10_000 ? 10 : changedLines > 1_000 ? 5 : 0;
  const highRiskByFile = new Map<string, number>();
  for (const finding of findings) {
    if (severityRank(finding.severity) >= severityRank("high")) {
      highRiskByFile.set(finding.file, (highRiskByFile.get(finding.file) ?? 0) + 1);
    }
  }
  const highestCluster = Math.max(0, ...highRiskByFile.values());
  if (highestCluster >= 5) {
    score += 15;
  } else if (highestCluster >= 3) {
    score += 10;
  } else if (highestCluster >= 2) {
    score += 5;
  }
  return score;
}

function calculateGeneratedDiscount(diff: ParsedDiff): number {
  const total = diff.files.reduce((sum, file) => sum + file.additions + file.deletions, 0);
  if (total === 0) {
    return 0;
  }
  const generated = diff.files
    .filter((file) => file.classification.categories.includes("generated") || file.classification.categories.includes("vendor"))
    .reduce((sum, file) => sum + file.additions + file.deletions, 0);
  return generated / total > 0.7 ? 10 : 0;
}

function calculateRiskScore(scoreBreakdown: ScoreBreakdown): number {
  return clampScore(
    scoreBreakdown.baseDiffScore +
      scoreBreakdown.severityScore +
      scoreBreakdown.correlatedRiskScore +
      scoreBreakdown.criticalFileScore +
      scoreBreakdown.testWeakeningScore +
      scoreBreakdown.unsafeScore +
      scoreBreakdown.apiChangeScore +
      scoreBreakdown.securityScore -
      scoreBreakdown.generatedCodeDiscount
  );
}

function countFindingsBySeverity(findings: Finding[]): Record<Severity, number> {
  return {
    info: findings.filter((finding) => finding.severity === "info").length,
    low: findings.filter((finding) => finding.severity === "low").length,
    medium: findings.filter((finding) => finding.severity === "medium").length,
    high: findings.filter((finding) => finding.severity === "high").length,
    critical: findings.filter((finding) => finding.severity === "critical").length
  };
}

function calculateTopRisks(findings: Finding[]): string[] {
  if (findings.length === 0) {
    return [];
  }
  const byRule = new Map<string, { title: string; count: number; severity: Severity }>();
  for (const finding of findings) {
    const current = byRule.get(finding.ruleId);
    if (!current) {
      byRule.set(finding.ruleId, { title: finding.title, count: 1, severity: finding.severity });
    } else {
      current.count += 1;
      current.severity = maxSeverity([current.severity, finding.severity]);
    }
  }

  return [...byRule.values()]
    .sort((left, right) => {
      const severity = severityRank(right.severity) - severityRank(left.severity);
      if (severity !== 0) return severity;
      if (right.count !== left.count) return right.count - left.count;
      return left.title.localeCompare(right.title);
    })
    .slice(0, 5)
    .map((item) => `${item.title} in ${item.count} ${item.count === 1 ? "place" : "places"}`);
}

function calculateReviewOrder(diff: ParsedDiff, findings: Finding[]): ReviewTarget[] {
  const byFile = new Map<string, Finding[]>();
  for (const finding of findings) {
    const list = byFile.get(finding.file) ?? [];
    list.push(finding);
    byFile.set(finding.file, list);
  }

  return diff.files
    .map<ReviewTarget>((file) => {
      const fileFindings = byFile.get(file.path) ?? [];
      const severityScore = fileFindings.reduce((sum, finding) => sum + SEVERITY_WEIGHTS[finding.severity], 0);
      const categoryScore =
        (file.classification.categories.includes("dependency") ? 8 : 0) +
        (file.classification.categories.includes("config") ? 6 : 0) +
        (file.classification.categories.includes("test") ? 4 : 0);
      const sizeScore = Math.min(20, Math.floor((file.additions + file.deletions) / 50));
      const score = Math.min(100, severityScore + categoryScore + sizeScore);
      const reasons = [
        ...fileFindings.slice(0, 3).map((finding) => `${finding.severity}: ${finding.title}`),
        ...(file.binary ? ["binary file changed"] : []),
        ...(file.classification.categories.includes("dependency") ? ["dependency manifest changed"] : []),
        ...(file.classification.categories.includes("config") ? ["configuration changed"] : [])
      ];
      return {
        file: file.path,
        score,
        findings: fileFindings.length,
        reasons: [...new Set(reasons)].slice(0, 4)
      };
    })
    .filter((target) => target.score > 0 || target.findings > 0)
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      if (right.findings !== left.findings) return right.findings - left.findings;
      return left.file.localeCompare(right.file);
    })
    .slice(0, 20);
}

function isProductionFinding(diff: ParsedDiff, finding: Finding): boolean {
  const file = diff.files.find((candidate) => candidate.path === finding.file);
  return file?.classification.primaryCategory === "production";
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
