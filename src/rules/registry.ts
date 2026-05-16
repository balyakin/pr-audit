import type { Rule } from "./types";
import { testMutationRules } from "./rules/test-mutation";
import { unsafeUsageRules } from "./rules/unsafe-usage";
import { hygieneRules } from "./rules/security-hygiene";
import { coverageRules } from "./rules/coverage";

export const ALL_RULES: Rule[] = [...testMutationRules, ...unsafeUsageRules, ...hygieneRules, ...coverageRules].sort((left, right) =>
  left.id.localeCompare(right.id)
);

export function findRule(ruleId: string): Rule | undefined {
  return ALL_RULES.find((rule) => rule.id === ruleId);
}
