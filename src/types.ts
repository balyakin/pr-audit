export type Severity = "info" | "low" | "medium" | "high" | "critical";
export type Confidence = "low" | "medium" | "high";
export type Intent =
  | "unknown"
  | "feature"
  | "bugfix"
  | "refactor"
  | "migration"
  | "dependency"
  | "docs"
  | "test";

export type FindingEvidenceKind = "added-line" | "removed-line" | "ast-node" | "metadata";

export interface Evidence {
  kind: FindingEvidenceKind;
  text: string;
  line?: number;
  lineSide?: "old" | "new";
  before?: string;
  after?: string;
  contextBefore?: string[];
  contextAfter?: string[];
}

export interface Finding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  file: string;
  startLine?: number;
  endLine?: number;
  hunkId?: string;
  message: string;
  evidence: Evidence[];
  recommendation?: string;
  tags: string[];
  fingerprint: string;
  groupId?: string;
  codeOwners?: string[];
  deduplicatedFrom?: string[];
}

export interface FindingGroup {
  id: string;
  title: string;
  severity: Severity;
  file?: string;
  ruleIds: string[];
  findingFingerprints: string[];
  message: string;
}

export interface ReviewTarget {
  file: string;
  score: number;
  findings: number;
  reasons: string[];
  codeOwners?: string[];
}

export interface ScoreBreakdown {
  baseDiffScore: number;
  severityScore: number;
  correlatedRiskScore: number;
  criticalFileScore: number;
  testWeakeningScore: number;
  unsafeScore: number;
  apiChangeScore: number;
  securityScore: number;
  generatedCodeDiscount: number;
}

export type TargetType = "github-pr" | "local-git" | "diff-file";

export interface AuditTarget {
  type: TargetType;
  repository?: string;
  pullRequest?: number;
  baseRef?: string;
  headRef?: string;
  intent?: Intent;
  offline?: boolean;
}

export interface AuditSummary {
  riskScore: number;
  filesChanged: number;
  binaryFilesChanged: number;
  linesAdded: number;
  linesDeleted: number;
  findingsTotal: number;
  findingsBySeverity: Record<Severity, number>;
  topRisks: string[];
  reviewOrder: ReviewTarget[];
  scoreBreakdown: ScoreBreakdown;
  packagesTouched?: string[];
}

export interface AuditReport {
  schemaVersion: string;
  minReaderVersion?: string;
  version: string;
  tool: {
    name: "pr-audit";
    version: string;
  };
  target: AuditTarget;
  summary: AuditSummary;
  findings: Finding[];
  findingGroups: FindingGroup[];
  limitations: string[];
  generatedAt: string;
}
