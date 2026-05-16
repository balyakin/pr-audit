import type { Intent, Severity } from "../types";

export interface ResolvedConfig {
  version: 1;
  intent: Intent;
  include: string[];
  exclude: string[];
  rules: Record<string, Severity | "off">;
  failOn?: Severity;
  maxRiskScore?: number;
  report: {
    maxFindings: number;
    contextLines: number;
  };
  scoring: {
    severityWeights: Record<Severity, number>;
  };
}

export const DEFAULT_CONFIG: ResolvedConfig = {
  version: 1,
  intent: "unknown",
  include: [],
  exclude: ["node_modules/**", "dist/**", "coverage/**", ".git/**"],
  rules: {},
  report: {
    maxFindings: 100,
    contextLines: 3
  },
  scoring: {
    severityWeights: {
      info: 1,
      low: 3,
      medium: 8,
      high: 18,
      critical: 35
    }
  }
};

export const INTENTS: Intent[] = ["unknown", "feature", "bugfix", "refactor", "migration", "dependency", "docs", "test"];
export const SEVERITIES: Severity[] = ["info", "low", "medium", "high", "critical"];

export function resolveConfig(overrides: Partial<ResolvedConfig> = {}): ResolvedConfig {
  return {
    ...DEFAULT_CONFIG,
    ...overrides,
    include: overrides.include ?? DEFAULT_CONFIG.include,
    exclude: overrides.exclude ?? DEFAULT_CONFIG.exclude,
    rules: {
      ...DEFAULT_CONFIG.rules,
      ...(overrides.rules ?? {})
    },
    report: {
      ...DEFAULT_CONFIG.report,
      ...(overrides.report ?? {})
    },
    scoring: {
      ...DEFAULT_CONFIG.scoring,
      ...(overrides.scoring ?? {}),
      severityWeights: {
        ...DEFAULT_CONFIG.scoring.severityWeights,
        ...(overrides.scoring?.severityWeights ?? {})
      }
    }
  };
}
