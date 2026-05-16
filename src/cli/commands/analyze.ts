import { Command } from "commander";
import { analyze, renderOutputSummary, type AnalyzeOptions } from "../../core/analyze";
import { createLogger } from "../../utils/logger";

export function analyzeCommand(): Command {
  const command = new Command("analyze");
  command
    .description("Analyze a GitHub PR, local git diff, staged changes, or unified diff file.")
    .argument("[target]", "GitHub PR URL or path to a unified diff file")
    .option("--repo <owner/repo>", "GitHub repository")
    .option("--pr <number>", "Pull Request number")
    .option("--base <ref>", "Base git ref")
    .option("--head <ref>", "Head git ref")
    .option("--staged", "Analyze staged changes")
    .option("--diff <path>", "Path to unified diff")
    .option("--diff-strategy <strategy>", "merge-base|range|staged")
    .option("--format <format>", "table|markdown|json|sarif|html|oneline")
    .option("--output <path>", "Output file")
    .option("--intent <kind>", "unknown|feature|bugfix|refactor|migration|dependency|docs|test")
    .option("--config <path>", "Config file path")
    .option("--strict-config", "Treat unknown config fields as errors")
    .option("--offline", "Disable all network calls")
    .option("--no-cache", "Disable cache")
    .option("--no-progress", "Disable progress output")
    .option("--baseline <path>", "Show only findings not present in previous report")
    .option("--suppress <fingerprint>", "Suppress one finding for this run", collect, [])
    .option("--fail-on <severity>", "low|medium|high|critical")
    .option("--max-risk-score <number>", "Fail when total score exceeds threshold")
    .option("--include <glob>", "Include files", collect)
    .option("--exclude <glob>", "Exclude files", collect)
    .option("--ci", "CI mode")
    .option("--no-ast", "Disable AST rules")
    .option("--debug", "Debug logs")
    .option("--quiet", "Only final result")
    .action(async (target: string | undefined, options: AnalyzeOptions) => {
      const analyzeOptions: AnalyzeOptions = {
        ...options,
        target
      };
      const logger = createLogger({
        quiet: options.quiet,
        debug: options.debug,
        progress: options.progress === false ? false : options.ci ? false : options.progress
      });
      const result = await analyze(analyzeOptions, logger);

      if (result.outputPath) {
        // With --output, always print the brief summary so the user knows where the report was saved.
        process.stdout.write(renderOutputSummary(result));
      } else if (options.quiet && result.format !== "json") {
        // --quiet without --output: emit only the one-line summary for non-machine-readable formats.
        process.stdout.write(renderOutputSummary(result));
      } else {
        process.stdout.write(result.rendered);
      }
      process.exitCode = result.exitCode;
    });

  return command;
}

function collect(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}
