import type { Severity } from "../types";

export const SEVERITY_ORDER: Severity[] = ["info", "low", "medium", "high", "critical"];

export const SEVERITY_WEIGHTS: Record<Severity, number> = {
  info: 1,
  low: 3,
  medium: 8,
  high: 18,
  critical: 35
};

export function severityRank(severity: Severity): number {
  return SEVERITY_ORDER.indexOf(severity);
}

export function compareSeverityDesc(left: Severity, right: Severity): number {
  return severityRank(right) - severityRank(left);
}

export function maxSeverity(values: Severity[]): Severity {
  return values.reduce<Severity>((current, next) => (severityRank(next) > severityRank(current) ? next : current), "info");
}

export function downgradeSeverity(severity: Severity, steps = 1): Severity {
  const nextIndex = Math.max(0, severityRank(severity) - steps);
  return SEVERITY_ORDER[nextIndex] ?? "info";
}

export function severityMeetsThreshold(severity: Severity, threshold: Severity): boolean {
  return severityRank(severity) >= severityRank(threshold);
}
