import type { ChangedFile, ParsedDiff } from "../diff/model";
import type { Finding, Intent, Severity } from "../types";
import type { ResolvedConfig } from "../config/schema";
import type { Logger } from "../utils/logger";

export interface RuleMetadata {
  languages?: string[];
  filePatterns?: string[];
  requiresAst?: boolean;
  requiresBeforeFile?: boolean;
  requiresAfterFile?: boolean;
  estimatedRuntimeMs?: number;
}

export interface RepositoryMetadata {
  root?: string;
  name?: string;
}

export interface RuleContext {
  diff: ParsedDiff;
  file: ChangedFile;
  beforeText?: string;
  afterText?: string;
  beforeAst?: unknown;
  afterAst?: unknown;
  config: ResolvedConfig;
  intent: Intent;
  repository?: RepositoryMetadata;
  logger: Logger;
}

export interface Rule {
  id: string;
  title: string;
  description: string;
  defaultSeverity: Severity;
  tags: string[];
  metadata: RuleMetadata;
  appliesTo(context: RuleContext): boolean;
  run(context: RuleContext): Promise<Finding[]> | Finding[];
}

export interface RuleExecutionResult {
  findings: Finding[];
  limitations: string[];
}
