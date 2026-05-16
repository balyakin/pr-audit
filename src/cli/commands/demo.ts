import { Command } from "commander";
import { analyze, renderOutputSummary, type AnalyzeOptions } from "../../core/analyze";
import { createLogger } from "../../utils/logger";

export function demoCommand(): Command {
  const command = new Command("demo");
  command
    .description("Run a reproducible local demo, or best-effort live GitHub PR demo with fallback.")
    .option("--live", "Try the public live demo PR first")
    .option("--format <format>", "table|markdown|json|oneline", "markdown")
    .option("--output <path>", "Output file")
    .option("--offline", "Disable network and force local fixture")
    .option("--quiet", "Only final result")
    .action(async (options: { live?: boolean; format: string; output?: string; offline?: boolean; quiet?: boolean }) => {
      const logger = createLogger({ quiet: options.quiet, progress: false });
      const output = options.output ?? defaultDemoOutput(options.format);
      const baseOptions: AnalyzeOptions = {
        format: options.format,
        output,
        intent: "migration",
        quiet: options.quiet,
        progress: false
      };

      let result;
      if (options.live && !options.offline) {
        try {
          result = await analyze(
            {
              ...baseOptions,
              repo: "oven-sh/bun",
              pr: "30412"
            },
            logger
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          process.stderr.write(`pr-audit demo: live demo unavailable, falling back to local fixture: ${message}\n`);
        }
      }

      if (!result) {
        result = await analyze(
          {
            ...baseOptions,
            diff: "examples/diffs/demo.diff",
            offline: true
          },
          logger
        );
      }

      process.stdout.write(renderOutputSummary(result));
      process.exitCode = result.exitCode;
    });

  return command;
}

function defaultDemoOutput(format: string): string {
  if (format === "json") return "examples/reports/demo-report.json";
  if (format === "table") return "examples/reports/demo-report.txt";
  if (format === "oneline") return "examples/reports/demo-report.txt";
  return "examples/reports/demo-report.md";
}
