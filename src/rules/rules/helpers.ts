import type { ChangedFile, DiffLine, Hunk } from "../../diff/model";
import type { Severity } from "../../types";
import { downgradeSeverity } from "../../scoring/severity";

export function addedLines(file: ChangedFile): Array<{ hunk: Hunk; line: DiffLine }> {
  return file.hunks.flatMap((hunk) => hunk.lines.filter((line) => line.type === "add").map((line) => ({ hunk, line })));
}

export function removedLines(file: ChangedFile): Array<{ hunk: Hunk; line: DiffLine }> {
  return file.hunks.flatMap((hunk) => hunk.lines.filter((line) => line.type === "remove").map((line) => ({ hunk, line })));
}

export function isTestFile(file: ChangedFile): boolean {
  return file.classification.categories.includes("test");
}

export function isGeneratedOrVendor(file: ChangedFile): boolean {
  return file.classification.categories.includes("generated") || file.classification.categories.includes("vendor");
}

export function isProductionFile(file: ChangedFile): boolean {
  return file.classification.primaryCategory === "production" || file.classification.categories.includes("production");
}

export function adjustSeverityForFile(file: ChangedFile, severity: Severity): Severity {
  if (isGeneratedOrVendor(file)) {
    return downgradeSeverity(severity, 1);
  }
  if (isTestFile(file) && severity !== "critical") {
    return downgradeSeverity(severity, 1);
  }
  return severity;
}

export function stripInlineComment(line: string, language?: string): string {
  if (language === "rust" || language === "go" || language === "typescript" || language === "javascript") {
    return stripLineAndBlockComments(line).trim();
  }
  return line.trim();
}

export function maskStringLiterals(line: string): string {
  let output = "";
  let quote: "\"" | "'" | "`" | undefined;
  let escaped = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = undefined;
        output += char;
        continue;
      }
      output += " ";
      continue;
    }

    if (char === "\"" || char === "'" || char === "`") {
      quote = char;
      output += char;
      continue;
    }

    output += char;
  }

  return output;
}

function stripLineAndBlockComments(line: string): string {
  let output = "";
  let quote: "\"" | "'" | "`" | undefined;
  let escaped = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (quote) {
      output += char;
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = undefined;
      }
      continue;
    }

    if (char === "\"" || char === "'" || char === "`") {
      quote = char;
      output += char;
      continue;
    }

    if (char === "/" && next === "/") {
      break;
    }

    if (char === "/" && next === "*") {
      const end = line.indexOf("*/", index + 2);
      if (end === -1) {
        break;
      }
      index = end + 1;
      continue;
    }

    output += char;
  }

  return output;
}

export function nearestAddedLineInHunk(hunk: Hunk): DiffLine | undefined {
  return hunk.lines.find((line) => line.type === "add");
}

export function nearestRemovedLineInHunk(hunk: Hunk): DiffLine | undefined {
  return hunk.lines.find((line) => line.type === "remove");
}
