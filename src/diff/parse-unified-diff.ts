import type { ChangedFile, DiffLine, Hunk, ParsedDiff } from "./model";
import { DiffParseError } from "./model";
import { classifyFile } from "./file-classifier";
import { normalizePath, stripDiffPrefix } from "../utils/path";

interface MutableChangedFile extends ChangedFile {
  currentOldPath?: string;
  currentNewPath?: string;
}

const HUNK_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;

export function parseUnifiedDiff(raw: string): ParsedDiff {
  const normalizedRaw = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const trimmed = normalizedRaw.trim();
  if (trimmed.length === 0) {
    return { files: [], raw, warnings: [] };
  }

  const lines = normalizedRaw.split("\n");
  const files: MutableChangedFile[] = [];
  const warnings: string[] = [];
  let current: MutableChangedFile | undefined;
  let currentHunk: Hunk | undefined;
  let oldLine = 0;
  let newLine = 0;

  const ensureFile = (lineNumber: number): MutableChangedFile => {
    if (!current) {
      throw new DiffParseError(`Malformed unified diff near line ${lineNumber}: content appears before a file header.`);
    }
    return current;
  };

  let malformedError: string | undefined;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const lineNumber = index + 1;

    try {
      if (line.length === 0 && index === lines.length - 1) {
        continue;
      }

      if (line.startsWith("diff --git ")) {
        const paths = parseGitDiffHeader(line);
        current = {
          oldPath: paths.oldPath,
          newPath: paths.newPath,
          path: paths.newPath ?? paths.oldPath ?? "unknown",
          status: "modified",
          binary: false,
          additions: 0,
          deletions: 0,
          hunks: [],
          classification: classifyFile(paths.newPath ?? paths.oldPath ?? "unknown")
        };
        files.push(current);
        currentHunk = undefined;
        continue;
      }

      if (line.startsWith("Binary files ") || line === "GIT binary patch") {
        const file = ensureFile(lineNumber);
        file.binary = true;
        file.classification = classifyFile(file.path, true);
        currentHunk = undefined;
        continue;
      }

      if (!current && (line.startsWith("--- ") || line.startsWith("+++ "))) {
        current = {
          path: "unknown",
          status: "modified",
          binary: false,
          additions: 0,
          deletions: 0,
          hunks: [],
          classification: classifyFile("unknown")
        };
        files.push(current);
      }

      if (line.startsWith("new file mode ")) {
        const file = ensureFile(lineNumber);
        file.status = "added";
        file.newMode = line.slice("new file mode ".length).trim();
        continue;
      }

      if (line.startsWith("deleted file mode ")) {
        const file = ensureFile(lineNumber);
        file.status = "deleted";
        file.oldMode = line.slice("deleted file mode ".length).trim();
        continue;
      }

      if (line.startsWith("old mode ")) {
        ensureFile(lineNumber).oldMode = line.slice("old mode ".length).trim();
        continue;
      }

      if (line.startsWith("new mode ")) {
        ensureFile(lineNumber).newMode = line.slice("new mode ".length).trim();
        continue;
      }

      if (line.startsWith("rename from ")) {
        const file = ensureFile(lineNumber);
        file.status = "renamed";
        file.oldPath = normalizePath(line.slice("rename from ".length));
        continue;
      }

      if (line.startsWith("rename to ")) {
        const file = ensureFile(lineNumber);
        file.status = "renamed";
        file.newPath = normalizePath(line.slice("rename to ".length));
        file.path = file.newPath;
        file.classification = classifyFile(file.path, file.binary);
        continue;
      }

      if (line.startsWith("copy from ")) {
        const file = ensureFile(lineNumber);
        file.status = "copied";
        file.oldPath = normalizePath(line.slice("copy from ".length));
        continue;
      }

      if (line.startsWith("copy to ")) {
        const file = ensureFile(lineNumber);
        file.status = "copied";
        file.newPath = normalizePath(line.slice("copy to ".length));
        file.path = file.newPath;
        file.classification = classifyFile(file.path, file.binary);
        continue;
      }

      if (line.startsWith("--- ")) {
        const file = ensureFile(lineNumber);
        file.currentOldPath = stripDiffPrefix(line.slice(4).trim());
        file.oldPath = file.currentOldPath;
        if (!file.newPath && file.oldPath) {
          file.path = file.oldPath;
        }
        continue;
      }

      if (line.startsWith("+++ ")) {
        const file = ensureFile(lineNumber);
        file.currentNewPath = stripDiffPrefix(line.slice(4).trim());
        file.newPath = file.currentNewPath;
        if (file.newPath) {
          file.path = file.newPath;
        } else if (file.oldPath) {
          file.path = file.oldPath;
        }
        if (!file.newPath) {
          file.status = "deleted";
        } else if (!file.oldPath) {
          file.status = "added";
        }
        file.classification = classifyFile(file.path, file.binary);
        continue;
      }

      const hunkMatch = HUNK_RE.exec(line);
      if (hunkMatch) {
        const file = ensureFile(lineNumber);
        const oldStart = Number.parseInt(requiredCapture(hunkMatch, 1), 10);
        const oldLines = Number.parseInt(hunkMatch[2] ?? "1", 10);
        const newStart = Number.parseInt(requiredCapture(hunkMatch, 3), 10);
        const newLines = Number.parseInt(hunkMatch[4] ?? "1", 10);
        const heading = hunkMatch[5]?.trim() || undefined;
        currentHunk = {
          id: `${file.path}:${oldStart},${oldLines}:${newStart},${newLines}:${heading ?? ""}`,
          oldStart,
          oldLines,
          newStart,
          newLines,
          heading,
          lines: []
        };
        file.hunks.push(currentHunk);
        oldLine = oldStart;
        newLine = newStart;
        continue;
      }

      if (line.startsWith("\\ No newline at end of file")) {
        if (currentHunk) {
          currentHunk.lines.push({
            type: "no-newline",
            content: "No newline at end of file",
            raw: line
          });
        } else {
          warnings.push(`Ignored no-newline marker outside a hunk near line ${lineNumber}.`);
        }
        continue;
      }

      if (currentHunk) {
        const file = ensureFile(lineNumber);
        const first = line[0];
        const content = line.slice(1);
        let diffLine: DiffLine;
        if (first === "+") {
          diffLine = { type: "add", content, raw: line, newLine };
          newLine += 1;
          file.additions += 1;
        } else if (first === "-") {
          diffLine = { type: "remove", content, raw: line, oldLine };
          oldLine += 1;
          file.deletions += 1;
        } else if (first === " ") {
          diffLine = { type: "context", content, raw: line, oldLine, newLine };
          oldLine += 1;
          newLine += 1;
        } else {
          throw new DiffParseError(`Malformed unified diff near line ${lineNumber}: expected hunk line prefix "+", "-" or space.`);
        }
        currentHunk.lines.push(diffLine);
        continue;
      }

      if (current) {
        if (isKnownMetadataLine(line)) {
          continue;
        }
        warnings.push(`Ignored unsupported diff metadata near line ${lineNumber}: ${line.slice(0, 80)}`);
        continue;
      }

      throw new DiffParseError("Input does not look like a unified diff.");
    } catch (error) {
      if (error instanceof DiffParseError) {
        malformedError = error.message;
        break; // Stop parsing and return the partial diff
      }
      throw error;
    }
  }

  if (files.length === 0 && !malformedError) {
    malformedError = "Input does not contain any unified diff file entries.";
  }

  return {
    files: files.map(({ currentOldPath: _currentOldPath, currentNewPath: _currentNewPath, ...file }) => ({
      ...file,
      classification: classifyFile(file.path, file.binary, sampleChangedText(file))
    })),
    raw,
    warnings,
    malformedError
  };
}

function parseGitDiffHeader(line: string): { oldPath?: string; newPath?: string } {
  const rest = line.slice("diff --git ".length);
  const tokens = splitGitHeaderTokens(rest);
  if (tokens.length >= 2) {
    return {
      oldPath: stripDiffPrefix(tokens[0] ?? ""),
      newPath: stripDiffPrefix(tokens[1] ?? "")
    };
  }

  const separator = rest.indexOf(" b/");
  if (separator > 0) {
    return {
      oldPath: stripDiffPrefix(rest.slice(0, separator)),
      newPath: stripDiffPrefix(rest.slice(separator + 1))
    };
  }

  return {
    oldPath: normalizePath(rest),
    newPath: normalizePath(rest)
  };
}

function splitGitHeaderTokens(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quoted = false;
  let escaped = false;

  for (const char of input) {
    if (escaped) {
      current += `\\${char}`;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === "\"") {
      quoted = !quoted;
      current += char;
      continue;
    }
    if (char === " " && !quoted) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    current += char;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function requiredCapture(match: RegExpExecArray, index: number): string {
  const value = match[index];
  if (value === undefined) {
    throw new DiffParseError("Internal parser error: missing hunk capture.");
  }
  return value;
}

function sampleChangedText(file: ChangedFile): string {
  return file.hunks
    .flatMap((hunk) => hunk.lines.slice(0, 40).map((line) => line.content))
    .join("\n")
    .slice(0, 4000);
}

function isKnownMetadataLine(line: string): boolean {
  return (
    line.startsWith("index ") ||
    line.startsWith("similarity index ") ||
    line.startsWith("dissimilarity index ") ||
    line.startsWith("deleted file mode ") ||
    line.startsWith("new file mode ") ||
    line.startsWith("old mode ") ||
    line.startsWith("new mode ") ||
    line.startsWith("rename from ") ||
    line.startsWith("rename to ") ||
    line.startsWith("copy from ") ||
    line.startsWith("copy to ")
  );
}
