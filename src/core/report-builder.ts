import type { AuditReport, AuditTarget, Finding, FindingGroup } from "../types";
import type { ParsedDiff } from "../diff/model";
import { calculateSummary } from "../scoring/risk-score";
import { REPORT_SCHEMA_VERSION, TOOL_NAME, TOOL_VERSION } from "../version";
import { utcNowIso } from "../utils/time";

export interface BuildReportInput {
  diff: ParsedDiff;
  findings: Finding[];
  groups: FindingGroup[];
  target: AuditTarget;
  limitations: string[];
}

export function buildAuditReport(input: BuildReportInput): AuditReport {
  const limitations = [...new Set([...input.diff.warnings, ...input.limitations])].sort();
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    version: TOOL_VERSION,
    tool: {
      name: TOOL_NAME,
      version: TOOL_VERSION
    },
    target: input.target,
    summary: calculateSummary({
      diff: input.diff,
      findings: input.findings,
      groups: input.groups,
      intent: input.target.intent
    }),
    findings: input.findings,
    findingGroups: input.groups,
    limitations,
    generatedAt: utcNowIso()
  };
}
