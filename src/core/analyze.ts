import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { minimatch } from "minimatch";
import type { AuditReport, Intent, Severity } from "../types";
import type { DiffStrategy } from "../input/types";
import type { ReportFormat } from "../reports";
import { assertSupportedReportFormat, renderReport } from "../reports";
import { DEFAULT_CONFIG, INTENTS, resolveConfig, SEVERITIES } from "../config/schema";
import { parseUnifiedDiff } from "../diff/parse-unified-diff";
import { DiffParseError, type ChangedFile, type ParsedDiff } from "../diff/model";
import { resolveInputSource } from "../input/source-resolver";
import { ALL_RULES } from "../rules/registry";
import { runRules } from "../rules/rule-engine";
import { buildAuditReport } from "./report-builder";
import { argumentError, inputError, reportError } from "./errors";
import { createLogger, type Logger } from "../utils/logger";
import { severityMeetsThreshold } from "../scoring/severity";

export interface AnalyzeOptions {
  target?: string;
  repo?: string;
  pr?: string;
  base?: string;
  head?: string;
  staged?: boolean;
  diff?: string;
  diffStrategy?: DiffStrategy;
  format?: string;
  output?: string;
  intent?: string;
  config?: string;
  strictConfig?: boolean;
  offline?: boolean;
  cache?: boolean;
  progress?: boolean;
  baseline?: string;
  suppress?: string[];
  failOn?: string;
  maxRiskScore?: string | number;
  include?: string[];
  exclude?: string[];
  ci?: boolean;
  ast?: boolean;
  debug?: boolean;
  quiet?: boolean;
}

export interface AnalyzeResult {
  report: AuditReport;
  rendered: string;
  format: ReportFormat;
  outputPath?: string;
  exitCode: 0 | 1 | 3;
}

export async function analyze(
  options: AnalyzeOptions,
  logger: Logger = createLogger({
    quiet: options.quiet,
    debug: options.debug,
    progress: options.progress === false ? false : options.ci ? false : options.progress
  })
): Promise<AnalyzeResult> {
  validateReservedOptions(options);
  const intent = parseIntent(options.intent);
  const failOn = options.failOn ? parseSeverity(options.failOn, "--fail-on") : undefined;
  const maxRiskScore = parseMaxRiskScore(options.maxRiskScore);
  const format = resolveReportFormat(options);

  logger.info("resolving input source");
  const source = await resolveInputSource({
    target: options.target,
    repo: options.repo,
    pr: options.pr,
    base: options.base,
    head: options.head,
    staged: options.staged,
    diff: options.diff,
    diffStrategy: options.diffStrategy,
    offline: options.offline,
    intent
  });

  let diff: ParsedDiff;
  try {
    logger.info("parsing unified diff");
    diff = parseUnifiedDiff(source.rawDiff);
  } catch (error) {
    if (error instanceof DiffParseError) {
      throw inputError(error.message);
    }
    throw error;
  }

  const filteredFiles = filterChangedFiles(diff.files, options.include ?? [], options.exclude ?? DEFAULT_CONFIG.exclude);
  const filteredDiff: ParsedDiff = {
    ...diff,
    files: filteredFiles
  };

  const config = resolveConfig({
    intent,
    include: options.include ?? [],
    exclude: options.exclude ?? DEFAULT_CONFIG.exclude,
    failOn,
    maxRiskScore
  });

  logger.info(`running ${ALL_RULES.length} deterministic rules on ${filteredDiff.files.length} files`);
  const ruleResult = await runRules({
    diff: filteredDiff,
    rules: ALL_RULES,
    config,
    logger
  });

  const allLimitations = [...source.limitations, ...ruleResult.limitations, ...binaryLimitations(filteredDiff)];
  if (diff.malformedError) {
    allLimitations.push(`Partial diff limitation: ${diff.malformedError}`);
  }

  const report = buildAuditReport({
    diff: filteredDiff,
    findings: ruleResult.findings,
    groups: ruleResult.groups,
    target: source.target,
    limitations: allLimitations
  });

  let rendered: string;
  try {
    rendered = renderReport(report, format);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw reportError(`Unable to render ${format} report: ${message}`);
  }

  let outputPath: string | undefined;
  if (options.output) {
    outputPath = resolve(options.output);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, rendered, "utf8");
  }

  return {
    report,
    rendered,
    format,
    outputPath,
    exitCode: diff.malformedError ? 3 : thresholdsFailed(report, failOn, maxRiskScore) ? 1 : 0
  };
}

export function renderOutputSummary(result: AnalyzeResult): string {
  const reportPath = result.outputPath ? ` | report: ${result.outputPath}` : "";
  return `Risk ${result.report.summary.riskScore}/100 | findings ${result.report.summary.findingsTotal} | files ${result.report.summary.filesChanged}${reportPath}\n`;
}

function validateReservedOptions(options: AnalyzeOptions): void {
  const unsupported: string[] = [];
  if (options.config) unsupported.push("--config");
  if (options.strictConfig) unsupported.push("--strict-config");
  if (options.baseline) unsupported.push("--baseline");
  if (options.suppress && options.suppress.length > 0) unsupported.push("--suppress");
  if (unsupported.length > 0) {
    throw argumentError(`${unsupported.join(", ")} not supported in this version.`);
  }

  if (options.diffStrategy && !["merge-base", "range", "staged"].includes(options.diffStrategy)) {
    throw argumentError(`Invalid --diff-strategy "${options.diffStrategy}". Expected merge-base, range, or staged.`);
  }
}

function parseIntent(value: string | undefined): Intent {
  const intent = value ?? "unknown";
  if (!INTENTS.includes(intent as Intent)) {
    throw argumentError(`Invalid --intent "${intent}". Expected one of: ${INTENTS.join(", ")}.`);
  }
  return intent as Intent;
}

function parseSeverity(value: string, optionName: string): Severity {
  const allowed = optionName === "--fail-on" ? SEVERITIES.filter((severity) => severity !== "info") : SEVERITIES;
  if (!allowed.includes(value as Severity)) {
    throw argumentError(`Invalid ${optionName} "${value}". Expected one of: ${allowed.join(", ")}.`);
  }
  return value as Severity;
}

function parseMaxRiskScore(value: string | number | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw argumentError("--max-risk-score must be a number between 0 and 100.");
  }
  return parsed;
}

function resolveReportFormat(options: AnalyzeOptions): ReportFormat {
  const requested = options.format ?? (options.ci && options.output ? "markdown" : "table");
  try {
    assertSupportedReportFormat(requested);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw argumentError(message);
  }
  return requested;
}

function filterChangedFiles(files: ChangedFile[], include: string[], exclude: string[]): ChangedFile[] {
  return files.filter((file) => {
    const included = include.length === 0 || include.some((pattern) => minimatch(file.path, pattern, { dot: true }));
    const excluded = exclude.some((pattern) => minimatch(file.path, pattern, { dot: true }));
    return included && !excluded;
  });
}

function thresholdsFailed(report: AuditReport, failOn: Severity | undefined, maxRiskScore: number | undefined): boolean {
  const severityFailed = failOn ? report.findings.some((finding) => severityMeetsThreshold(finding.severity, failOn)) : false;
  const scoreFailed = maxRiskScore !== undefined ? report.summary.riskScore > maxRiskScore : false;
  return severityFailed || scoreFailed;
}

function binaryLimitations(diff: ParsedDiff): string[] {
  const binaryFiles = diff.files.filter((file) => file.binary).map((file) => file.path).sort();
  if (binaryFiles.length === 0) {
    return [];
  }
  const listed = binaryFiles.slice(0, 10).join(", ");
  const suffix = binaryFiles.length > 10 ? ` and ${binaryFiles.length - 10} more` : "";
  return [`Binary files are counted but not analyzed by content rules: ${listed}${suffix}.`];
}
