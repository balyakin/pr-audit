import type { Rule } from "../types";
import { createFinding } from "../finding";
import { addedLines, adjustSeverityForFile } from "./helpers";
import { looksLikeSecret } from "../../utils/redact";

const MERGE_CONFLICT_RE = /^(?:<{7}|={7}|>{7})(?:\s|$)/;

export const hygieneRules: Rule[] = [
  {
    id: "hygiene/merge-conflict-marker",
    title: "Merge conflict marker added",
    description: "Flags conflict markers added to the diff.",
    defaultSeverity: "critical",
    tags: ["hygiene", "review-priority"],
    metadata: { estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => MERGE_CONFLICT_RE.test(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "hygiene/merge-conflict-marker",
            title: "Merge conflict marker added",
            severity: "critical",
            confidence: "high",
            file,
            hunk,
            line,
            message: "A merge conflict marker was added to the file.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Resolve the conflict before review or merge.",
            tags: ["hygiene"]
          })
        )
  },
  {
    id: "security/secret-added",
    title: "Secret-like value added",
    description: "Flags token, key and password-like values added to the diff. Evidence is redacted before reporting.",
    defaultSeverity: "critical",
    tags: ["security", "review-priority"],
    metadata: { estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => looksLikeSecret(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "security/secret-added",
            title: "Secret-like value added",
            severity: adjustSeverityForFile(file, "critical"),
            confidence: file.classification.categories.includes("test") ? "low" : "medium",
            file,
            hunk,
            line,
            message: "A secret-like value was added. The report masks the value, but the real diff may contain a credential.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Rotate the credential if real, remove it from git history, and use a secret manager or CI secret.",
            tags: ["security", "secret"]
          })
        )
  }
];
