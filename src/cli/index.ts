#!/usr/bin/env node
import { Command, InvalidArgumentError } from "commander";
import { analyzeCommand } from "./commands/analyze";
import { demoCommand } from "./commands/demo";
import { rulesCommand } from "./commands/rules";
import { explainCommand } from "./commands/explain";
import { initCommand } from "./commands/init";
import { PrAuditError } from "../core/errors";
import { TOOL_VERSION } from "../version";

const program = new Command();

program
  .name("pr-audit")
  .description("Find risky changes in huge AI-assisted pull requests.")
  .version(TOOL_VERSION)
  .showHelpAfterError();

program.addCommand(analyzeCommand());
program.addCommand(demoCommand());
program.addCommand(rulesCommand());
program.addCommand(explainCommand());
program.addCommand(initCommand());

program.exitOverride();

try {
  await program.parseAsync(process.argv);
} catch (error) {
  if (error instanceof PrAuditError) {
    process.stderr.write(`pr-audit error: ${error.message}\n`);
    process.exit(error.exitCode);
  }
  if (error instanceof InvalidArgumentError) {
    process.stderr.write(`pr-audit argument error: ${error.message}\n`);
    process.exit(2);
  }
  if (isCommanderError(error)) {
    const exitCode = error.exitCode === 0 ? 0 : 2;
    if (error.message && exitCode !== 0) {
      process.stderr.write(`${error.message}\n`);
    }
    process.exit(exitCode);
  }
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stderr.write(`pr-audit internal error: ${message}\n`);
  process.exit(4);
}

function isCommanderError(error: unknown): error is { code: string; exitCode: number; message: string } {
  return typeof error === "object" && error !== null && "code" in error && "exitCode" in error;
}
