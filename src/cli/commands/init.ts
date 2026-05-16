import { Command } from "commander";
import { PrAuditError } from "../../core/errors";

export function initCommand(): Command {
  const command = new Command("init");
  command.description("Create a pr-audit config file. Available in v0.2.").action(() => {
    throw new PrAuditError("pr-audit init not supported in this version.", 2);
  });
  return command;
}
