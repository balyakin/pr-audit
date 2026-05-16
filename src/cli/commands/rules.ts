import { Command } from "commander";
import { ALL_RULES } from "../../rules/registry";
import { PrAuditError } from "../../core/errors";

export function rulesCommand(): Command {
  const command = new Command("rules");
  command
    .description("List available deterministic rules.")
    .option("--format <format>", "table|json", "table")
    .action((options: { format: string }) => {
      if (options.format === "json") {
        process.stdout.write(`${JSON.stringify(ALL_RULES.map(serializeRule), null, 2)}\n`);
        return;
      }
      if (options.format !== "table") {
        throw new PrAuditError(`rules --format ${options.format} not supported in this version.`, 2);
      }
      process.stdout.write("Rule ID                                      Severity  Description\n");
      process.stdout.write("--------------------------------------------------------------------------------\n");
      for (const rule of ALL_RULES) {
        process.stdout.write(`${rule.id.padEnd(44)} ${rule.defaultSeverity.padEnd(8)} ${rule.title}\n`);
      }
    });
  return command;
}

function serializeRule(rule: (typeof ALL_RULES)[number]) {
  return {
    id: rule.id,
    title: rule.title,
    description: rule.description,
    defaultSeverity: rule.defaultSeverity,
    tags: rule.tags,
    metadata: rule.metadata
  };
}
