import type { Rule } from "../types";
import { createFinding } from "../finding";

export const coverageRules: Rule[] = [
  {
    id: "coverage/production-changed-tests-unchanged",
    title: "Production code changed but tests unchanged",
    description: "Flags PRs where a significant amount of production code was changed, but very few test lines were added or modified.",
    defaultSeverity: "medium",
    tags: ["coverage", "review-priority"],
    metadata: { estimatedRuntimeMs: 1 },
    appliesTo: ({ diff, file }) => diff.files.length > 0 && file.path === diff.files[0]?.path,
    run: ({ diff, file }) => {
      let productionChanges = 0;
      let testChanges = 0;
      let hasConfigOrDependencyChanges = false;

      for (const f of diff.files) {
        const changes = f.additions + f.deletions;
        if (f.classification.categories.includes("test")) {
          testChanges += changes;
        } else if (f.classification.primaryCategory === "production" || f.classification.categories.includes("production")) {
          productionChanges += changes;
        }

        if (f.classification.categories.includes("dependency") || f.classification.categories.includes("config")) {
          hasConfigOrDependencyChanges = true;
        }
      }

      if (productionChanges >= 500 && testChanges <= 20) {
        const severity = hasConfigOrDependencyChanges ? "high" : "medium";
        return [
          createFinding({
            ruleId: "coverage/production-changed-tests-unchanged",
            title: "Production code changed but tests unchanged",
            severity,
            confidence: "medium",
            file,
            message: `Production code changed significantly (${productionChanges} lines) but tests were barely touched (${testChanges} lines).`,
            evidence: [{ kind: "metadata", text: `${productionChanges} production lines changed, ${testChanges} test lines changed` }],
            recommendation: "Review if the lack of tests is justified, or ask the author to add tests.",
            tags: ["coverage"]
          })
        ];
      }

      return [];
    }
  }
];
