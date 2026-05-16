import type { Rule } from "../types";
import { createFinding } from "../finding";
import { addedLines, adjustSeverityForFile, isGeneratedOrVendor, isProductionFile, maskStringLiterals, stripInlineComment } from "./helpers";

const TS_ANY_RE = /(?::\s*any\b|=\s*any\b|\bas\s+any\b|<\s*any\s*>|\b[A-Za-z_$][\w$]*\s*<[^>\n]*\bany\b[^>\n]*>)/;
const TS_IGNORE_RE = /^\s*(?:(?:\/\/)|(?:\/\*))\s*@ts-(?:ignore|nocheck|expect-error)\b/;
const TS_CAST_RE = /as\s+unknown\s+as\s+[A-Za-z_$][\w$<>{},.[\]\s]*/;
const RUST_UNSAFE_RE = /\bunsafe\b/;
const RUST_UNWRAP_EXPECT_RE = /\.(?:unwrap|expect)\s*\(/;
const GO_UNSAFE_IMPORT_RE = /\bimport\s+(?:\(\s*)?(?:[_A-Za-z][\w.]*\s+)?"unsafe"/;
const GO_UNSAFE_IMPORT_ENTRY_RE = /^\s*(?:[_A-Za-z][\w.]*\s+)?"unsafe"\s*$/;
const GO_UNSAFE_USAGE_RE = /\bunsafe\b/;
const GO_PANIC_RE = /\bpanic\s*\(/;

export const unsafeUsageRules: Rule[] = [
  {
    id: "unsafe/rust-unsafe-added",
    title: "Rust unsafe added",
    description: "Flags newly added Rust unsafe blocks, functions or impls.",
    defaultSeverity: "high",
    tags: ["rust", "unsafe", "review-priority"],
    metadata: { languages: ["rust"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.classification.language === "rust" && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => RUST_UNSAFE_RE.test(codeWithoutCommentsOrStrings(line.content, "rust")))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "unsafe/rust-unsafe-added",
            title: "Rust unsafe added",
            severity: adjustSeverityForFile(file, "high"),
            confidence: "medium",
            file,
            hunk,
            line,
            message: isGeneratedOrVendor(file)
              ? "Rust unsafe was added in generated/vendor code. It is discounted but still worth checking."
              : "Rust unsafe was added. This bypasses compiler safety guarantees and should be reviewed closely.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Require a safety invariant comment and focused review of pointer/lifetime assumptions.",
            tags: ["rust", "unsafe"]
          })
        )
  },
  {
    id: "unsafe/rust-unwrap-expect-added",
    title: "Rust unwrap/expect added",
    description: "Flags newly added unwrap()/expect() calls in production Rust code.",
    defaultSeverity: "medium",
    tags: ["rust", "reliability"],
    metadata: { languages: ["rust"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.classification.language === "rust" && !file.binary && isProductionFile(file),
    run: ({ file }) => {
      const matches = addedLines(file).filter(({ line }) => RUST_UNWRAP_EXPECT_RE.test(stripInlineComment(line.content, "rust")));
      if (matches.length === 0) {
        return [];
      }
      return matches.map(({ hunk, line }) =>
        createFinding({
          ruleId: "unsafe/rust-unwrap-expect-added",
          title: "Rust unwrap/expect added",
          severity: adjustSeverityForFile(file, "medium"),
          confidence: "medium",
          file,
          hunk,
          line,
          message: "A panic-prone unwrap()/expect() call was added to production Rust code.",
          evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
          recommendation: "Check whether the error path should be handled explicitly or documented as impossible.",
          tags: ["rust", "reliability"]
        })
      );
    }
  },
  {
    id: "unsafe/typescript-any-added",
    title: "TypeScript any added",
    description: "Flags newly added any types.",
    defaultSeverity: "medium",
    tags: ["typescript", "type-safety"],
    metadata: { languages: ["typescript"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.classification.language === "typescript" && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => TS_ANY_RE.test(codeWithoutCommentsOrStrings(line.content, "typescript")))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "unsafe/typescript-any-added",
            title: "TypeScript any added",
            severity: adjustSeverityForFile(file, "medium"),
            confidence: "medium",
            file,
            hunk,
            line,
            message: "An `any` type was added. This can hide type errors, especially in public API surfaces.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Prefer a specific type, `unknown` plus validation, or a narrow generic constraint.",
            tags: ["typescript", "type-safety"]
          })
        )
  },
  {
    id: "unsafe/typescript-ignore-added",
    title: "TypeScript check suppression added",
    description: "Flags @ts-ignore, @ts-nocheck and @ts-expect-error additions.",
    defaultSeverity: "high",
    tags: ["typescript", "type-safety", "review-priority"],
    metadata: { languages: ["typescript", "javascript"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => ["typescript", "javascript"].includes(file.classification.language ?? "") && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => TS_IGNORE_RE.test(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "unsafe/typescript-ignore-added",
            title: "TypeScript check suppression added",
            severity: adjustSeverityForFile(file, "high"),
            confidence: "medium",
            file,
            hunk,
            line,
            message: "A TypeScript diagnostic suppression was added.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Require a precise explanation and prefer a type-level fix over suppressing diagnostics.",
            tags: ["typescript", "type-safety"]
          })
        )
  },
  {
    id: "unsafe/typescript-cast-added",
    title: "Suspicious TypeScript cast added",
    description: "Flags double casts through unknown.",
    defaultSeverity: "medium",
    tags: ["typescript", "type-safety"],
    metadata: { languages: ["typescript"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.classification.language === "typescript" && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => TS_CAST_RE.test(codeWithoutCommentsOrStrings(line.content, "typescript")))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "unsafe/typescript-cast-added",
            title: "Suspicious TypeScript cast added",
            severity: adjustSeverityForFile(file, "medium"),
            confidence: "medium",
            file,
            hunk,
            line,
            message: "A double cast through `unknown` was added.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Review whether runtime validation or a narrower type guard would be safer.",
            tags: ["typescript", "type-safety"]
          })
        )
  },
  {
    id: "unsafe/go-unsafe-added",
    title: "Go unsafe added",
    description: "Flags added Go unsafe imports or usages.",
    defaultSeverity: "high",
    tags: ["go", "unsafe", "review-priority"],
    metadata: { languages: ["go"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.classification.language === "go" && !file.binary,
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => isGoUnsafeAdded(line.content))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "unsafe/go-unsafe-added",
            title: "Go unsafe added",
            severity: adjustSeverityForFile(file, "high"),
            confidence: "medium",
            file,
            hunk,
            line,
            message: "Go unsafe usage was added.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Review memory safety assumptions and require comments for unsafe usage.",
            tags: ["go", "unsafe"]
          })
        )
  },
  {
    id: "unsafe/go-panic-added",
    title: "Go panic added",
    description: "Flags added panic() calls in production Go code.",
    defaultSeverity: "medium",
    tags: ["go", "reliability"],
    metadata: { languages: ["go"], estimatedRuntimeMs: 1 },
    appliesTo: ({ file }) => file.classification.language === "go" && !file.binary && isProductionFile(file),
    run: ({ file }) =>
      addedLines(file)
        .filter(({ line }) => GO_PANIC_RE.test(codeWithoutCommentsOrStrings(line.content, "go")))
        .map(({ hunk, line }) =>
          createFinding({
            ruleId: "unsafe/go-panic-added",
            title: "Go panic added",
            severity: adjustSeverityForFile(file, "medium"),
            confidence: "medium",
            file,
            hunk,
            line,
            message: "A panic() call was added to production Go code.",
            evidence: [{ kind: "added-line", text: line.content, line: line.newLine, lineSide: "new" }],
            recommendation: "Check whether the caller can receive and handle an error instead.",
            tags: ["go", "reliability"]
          })
        )
  }
];

function codeWithoutCommentsOrStrings(line: string, language: "rust" | "go" | "typescript" | "javascript"): string {
  return maskStringLiterals(stripInlineComment(line, language));
}

function isGoUnsafeAdded(line: string): boolean {
  const withoutComments = stripInlineComment(line, "go");
  if (GO_UNSAFE_IMPORT_RE.test(withoutComments)) {
    return true;
  }
  if (GO_UNSAFE_IMPORT_ENTRY_RE.test(withoutComments)) {
    return true;
  }
  return GO_UNSAFE_USAGE_RE.test(maskStringLiterals(withoutComments));
}
