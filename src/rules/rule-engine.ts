import type { Finding, FindingGroup } from "../types";
import type { ParsedDiff } from "../diff/model";
import type { ResolvedConfig } from "../config/schema";
import { maxSeverity, compareSeverityDesc } from "../scoring/severity";
import type { Logger } from "../utils/logger";
import type { Rule, RuleContext, RuleExecutionResult } from "./types";

export interface RunRulesInput {
  diff: ParsedDiff;
  rules: Rule[];
  config: ResolvedConfig;
  logger: Logger;
}

export interface RunRulesOutput extends RuleExecutionResult {
  groups: FindingGroup[];
}

export async function runRules(input: RunRulesInput): Promise<RunRulesOutput> {
  const findings: Finding[] = [];
  const limitations: string[] = [];

  for (const file of input.diff.files) {
    for (const rule of input.rules) {
      const override = input.config.rules[rule.id];
      if (override === "off") {
        continue;
      }

      const context: RuleContext = {
        diff: input.diff,
        file,
        config: input.config,
        intent: input.config.intent,
        logger: input.logger
      };

      try {
        if (!rule.appliesTo(context)) {
          continue;
        }
        const ruleFindings = await Promise.resolve(rule.run(context));
        for (const finding of ruleFindings) {
          findings.push({
            ...finding,
            severity: override ?? finding.severity
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        limitations.push(`Rule ${rule.id} failed for ${file.path}: ${message}`);
      }
    }
  }

  const deduped = deduplicateFindings(findings);
  const groups = groupFindings(deduped);
  const ordered = sortFindings(deduped);
  return {
    findings: ordered,
    groups,
    limitations
  };
}

export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((left, right) => {
    const severity = compareSeverityDesc(left.severity, right.severity);
    if (severity !== 0) return severity;
    const file = left.file.localeCompare(right.file);
    if (file !== 0) return file;
    const line = (left.startLine ?? 0) - (right.startLine ?? 0);
    if (line !== 0) return line;
    const rule = left.ruleId.localeCompare(right.ruleId);
    if (rule !== 0) return rule;
    return left.fingerprint.localeCompare(right.fingerprint);
  });
}

function deduplicateFindings(findings: Finding[]): Finding[] {
  const byFingerprint = new Map<string, Finding>();

  for (const finding of findings) {
    const existing = byFingerprint.get(finding.fingerprint);
    if (!existing) {
      byFingerprint.set(finding.fingerprint, finding);
      continue;
    }

    byFingerprint.set(finding.fingerprint, {
      ...existing,
      severity: maxSeverity([existing.severity, finding.severity]),
      deduplicatedFrom: [...(existing.deduplicatedFrom ?? []), finding.id]
    });
  }

  return [...byFingerprint.values()];
}

function groupFindings(findings: Finding[]): FindingGroup[] {
  const candidateMap = new Map<string, { file: string; line: number; findings: Finding[] }>();

  for (const finding of findings) {
    if (finding.startLine === undefined) {
      continue;
    }
    const key = `${finding.file}\0${finding.startLine}`;
    const entry = candidateMap.get(key) ?? { file: finding.file, line: finding.startLine, findings: [] };
    entry.findings.push(finding);
    candidateMap.set(key, entry);
  }

  const groups: FindingGroup[] = [];
  for (const entry of candidateMap.values()) {
    const list = entry.findings;
    if (list.length < 2) {
      continue;
    }
    const severity = maxSeverity(list.map((finding) => finding.severity));
    const id = `group:${entry.file}:${entry.line}`;
    for (const finding of list) {
      finding.groupId = id;
    }
    groups.push({
      id,
      title: `${list.length} findings on the same diff line`,
      severity,
      file: entry.file,
      ruleIds: [...new Set(list.map((finding) => finding.ruleId))].sort(),
      findingFingerprints: list.map((finding) => finding.fingerprint).sort(),
      message: list.map((finding) => finding.title).join("; ")
    });
  }

  return groups.sort((left, right) => {
    const severity = compareSeverityDesc(left.severity, right.severity);
    if (severity !== 0) return severity;
    return left.id.localeCompare(right.id);
  });
}
