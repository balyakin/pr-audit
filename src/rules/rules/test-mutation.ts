import type { Rule } from "../types";
import type { DiffLine } from "../../diff/model";
import { createFinding } from "../finding";
import { addedLines, removedLines, isTestFile, nearestAddedLineInHunk } from "./helpers";

const ASSERTION_RE =
  /\b(?:expect|assert|assert_eq!|assert_ne!|assert!|should|t\.equal|t\.is|t\.deepEqual|require\.equal|require\.deepEqual)\b|\.to(?:Be|Equal|StrictEqual|Contain|Match|Throw|Have|Include)/;

const SKIP_RE = /\b(?:test|it|describe|suite)\.skip\s*\(|#\s*\[\s*ignore\s*\]/;
const TODO_RE = /\b(?:test|it)\.todo\s*\(|\b(?:TODO|FIXME)\b|placeholder|temporar(?:y|ily)/i;
const SLEEP_RE = /\b(?:sleep|delay|setTimeout|setInterval|tokio::time::sleep|std::thread::sleep)\s*\(/;

const WEAKENING_PATTERNS: Array<{ from: RegExp; to: RegExp; label: string }> = [
  { from: /\.to(?:Strict)?Equal\s*\(/, to: /\.to(?:Contain|MatchObject|BeDefined|BeTruthy)\s*\(/, label: "strict matcher replaced by weaker matcher" },
  { from: /\.toBe\s*\(/, to: /\.to(?:BeDefined|BeTruthy|BeFalsy)\s*\(/, label: "exact matcher replaced by truthiness matcher" },
  { from: /===|assert_eq!|\.toStrictEqual\s*\(/, to: /==|assert!\s*\(|\.toEqual\s*\(/, label: "strict equality weakened" }
];

export const testMutationRules: Rule[] = [
  {
    id: "test-mutation/assertion-removed",
    title: "Removed assertion in test file",
    description: "Flags removed assertions from test files because they can hide regressions in large diffs.",
    defaultSeverity: "high",
    tags: ["test", "review-priority"],
    metadata: { languages: ["typescript", "javascript", "rust", "go"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => isTestFile(file) && !file.binary,
    run: ({ file }) =>
      removedLines(file)
        .filter(({ line }) => ASSERTION_RE.test(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "test-mutation/assertion-removed",
            title: "Removed assertion in test file",
            severity: "high",
            confidence: "medium",
            file,
            hunk,
            line,
            message: "An assertion was removed from a test file. Review whether this weakens the regression signal.",
            evidence: [
              {
                kind: "removed-line",
                text: line.content,
                line: line.oldLine,
                lineSide: "old"
              }
            ],
            recommendation: "Verify why the assertion was removed and ask for an explanation or replacement coverage in the PR.",
            tags: ["test", "assertion"]
          })
        )
  },
  {
    id: "test-mutation/expectation-changed",
    title: "Changed assertion expectation",
    description: "Flags hunks where a test assertion is removed and another assertion is added nearby.",
    defaultSeverity: "medium",
    tags: ["test", "review-priority"],
    metadata: { languages: ["typescript", "javascript", "rust", "go"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => isTestFile(file) && !file.binary,
    run: ({ file }) => {
      const findings = [];
      for (const hunk of file.hunks) {
        const removed = hunk.lines.filter((line) => line.type === "remove" && ASSERTION_RE.test(line.content));
        const added = hunk.lines.filter((line) => line.type === "add" && ASSERTION_RE.test(line.content));
        for (const [removedLine, addedLine] of pairAssertionLines(removed, added)) {
          if (removedLine.content.trim() === addedLine.content.trim()) {
            continue;
          }
          findings.push(
            createFinding({
              ruleId: "test-mutation/expectation-changed",
              title: "Changed assertion expectation",
              severity: "medium",
              confidence: "medium",
              file,
              hunk,
              line: addedLine,
              message: "A test assertion changed in the same hunk. Confirm the expected value changed for a valid product reason.",
              evidence: [
                { kind: "removed-line", text: removedLine.content, line: removedLine.oldLine, lineSide: "old" },
                { kind: "added-line", text: addedLine.content, line: addedLine.newLine, lineSide: "new" }
              ],
              recommendation: "Check whether production behavior changed accordingly and whether the new expectation is intentionally weaker.",
              tags: ["test", "assertion"]
            })
          );
        }
      }
      return findings;
    }
  },
  {
    id: "test-mutation/skip-added",
    title: "Skipped test added",
    description: "Flags newly skipped tests.",
    defaultSeverity: "high",
    tags: ["test", "review-priority"],
    metadata: { languages: ["typescript", "javascript", "rust"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => isTestFile(file) && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => SKIP_RE.test(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "test-mutation/skip-added",
            title: "Skipped test added",
            severity: "high",
            confidence: "medium",
            file,
            hunk,
            line,
            message: "A skipped test was added. Skips in large PRs can hide failing behavior.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Require a clear reason for the skip and a follow-up plan, or keep the test active.",
            tags: ["test", "skip"]
          })
        )
  },
  {
    id: "test-mutation/todo-added",
    title: "Test placeholder added",
    description: "Flags test TODOs and placeholder tests.",
    defaultSeverity: "medium",
    tags: ["test"],
    metadata: { languages: ["typescript", "javascript", "rust", "go"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => isTestFile(file) && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => TODO_RE.test(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "test-mutation/todo-added",
            title: "Test placeholder added",
            severity: "medium",
            confidence: "low",
            file,
            hunk,
            line,
            message: "A TODO or placeholder appeared in test code.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Ask whether this is temporary and whether the PR should include executable coverage instead.",
            tags: ["test", "todo"]
          })
        )
  },
  {
    id: "test-mutation/sleep-added",
    title: "Sleep added to test",
    description: "Flags sleeps and timers added to tests because they often hide flakiness.",
    defaultSeverity: "medium",
    tags: ["test", "flaky"],
    metadata: { languages: ["typescript", "javascript", "rust", "go"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => isTestFile(file) && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => SLEEP_RE.test(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "test-mutation/sleep-added",
            title: "Sleep added to test",
            severity: "medium",
            confidence: "medium",
            file,
            hunk,
            line,
            message: "A sleep or timer was added to a test, which can make failures slower and less deterministic.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Prefer deterministic synchronization or explicit fake timers over sleeps.",
            tags: ["test", "flaky"]
          })
        )
  },
  {
    id: "test-mutation/assertion-weakened",
    title: "Assertion appears weakened",
    description: "Flags common matcher changes that make assertions less precise.",
    defaultSeverity: "high",
    tags: ["test", "review-priority"],
    metadata: { languages: ["typescript", "javascript", "rust"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => isTestFile(file) && !file.binary,
    run: ({ file }) => {
      const findings = [];
      for (const hunk of file.hunks) {
        const removed = hunk.lines.filter((line) => line.type === "remove" && ASSERTION_RE.test(line.content));
        const added = hunk.lines.filter((line) => line.type === "add" && ASSERTION_RE.test(line.content));
        for (const [removedLine, addedLine] of pairAssertionLines(removed, added)) {
          const weakening = WEAKENING_PATTERNS.find((pattern) => pattern.from.test(removedLine.content) && pattern.to.test(addedLine.content));
          if (!weakening) {
            continue;
          }
          findings.push(
            createFinding({
              ruleId: "test-mutation/assertion-weakened",
              title: "Assertion appears weakened",
              severity: "high",
              confidence: "medium",
              file,
              hunk,
              line: addedLine,
              message: `A test assertion may have been weakened: ${weakening.label}.`,
              evidence: [
                { kind: "removed-line", text: removedLine.content, line: removedLine.oldLine, lineSide: "old" },
                { kind: "added-line", text: addedLine.content, line: addedLine.newLine, lineSide: "new" }
              ],
              recommendation: "Verify that the weaker assertion still protects the behavior that matters.",
              tags: ["test", "assertion"]
            })
          );
        }
      }
      return findings;
    }
  },
  {
    id: "test-mutation/snapshot-large-change",
    title: "Large snapshot update",
    description: "Flags large snapshot churn for focused review.",
    defaultSeverity: "medium",
    tags: ["test", "snapshot"],
    metadata: { languages: ["javascript", "typescript"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.path.endsWith(".snap") && !file.binary,
    run: ({ file }) => {
      const changed = file.additions + file.deletions;
      if (changed < 100) {
        return [];
      }
      const firstHunk = file.hunks[0];
      const line = firstHunk ? nearestAddedLineInHunk(firstHunk) : undefined;
      return [
        createFinding({
          ruleId: "test-mutation/snapshot-large-change",
          title: "Large snapshot update",
          severity: "medium",
          confidence: "low",
          file,
          hunk: firstHunk,
          line,
          message: `Snapshot changed by ${changed} lines. Large snapshot updates deserve explicit review.`,
          evidence: [{ kind: "metadata", text: `${file.additions} additions, ${file.deletions} deletions` }],
          recommendation: "Review the rendered output or serialized structure, not only the snapshot diff.",
          tags: ["test", "snapshot"]
        })
      ];
    }
  }
];

function pairAssertionLines(removed: DiffLine[], added: DiffLine[]): Array<[DiffLine, DiffLine]> {
  const count = Math.min(removed.length, added.length);
  const pairs: Array<[DiffLine, DiffLine]> = [];
  for (let index = 0; index < count; index += 1) {
    const removedLine = removed[index];
    const addedLine = added[index];
    if (removedLine && addedLine) {
      pairs.push([removedLine, addedLine]);
    }
  }
  return pairs;
}
