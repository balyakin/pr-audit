import { Command } from "commander";
import { findRule } from "../../rules/registry";
import { PrAuditError } from "../../core/errors";

export function explainCommand(): Command {
  const command = new Command("explain");
  command
    .description("Explain a rule.")
    .argument("<rule-id>", "Rule ID, for example test-mutation/assertion-removed")
    .action((ruleId: string) => {
      const rule = findRule(ruleId);
      if (!rule) {
        throw new PrAuditError(`Unknown rule "${ruleId}". Run pr-audit rules to list available rules.`, 2);
      }
      process.stdout.write(`# ${rule.id}\n\n`);
      process.stdout.write(`${rule.title}\n\n`);
      process.stdout.write(`${rule.description}\n\n`);
      process.stdout.write(`Default severity: ${rule.defaultSeverity}\n`);
      process.stdout.write(`Tags: ${rule.tags.join(", ")}\n`);
      if (rule.metadata.languages?.length) {
        process.stdout.write(`Languages: ${rule.metadata.languages.join(", ")}\n`);
      }
      process.stdout.write("Data used: diff-only heuristics in v0.1.\n");
    });
  return command;
}
