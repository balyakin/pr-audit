export type FileStatus = "added" | "deleted" | "modified" | "renamed" | "copied";
export type FileCategory =
  | "production"
  | "test"
  | "config"
  | "dependency"
  | "generated"
  | "vendor"
  | "docs"
  | "binary";

export type DiffLineType = "add" | "remove" | "context" | "no-newline";

export interface DiffLine {
  type: DiffLineType;
  content: string;
  raw: string;
  oldLine?: number;
  newLine?: number;
}

export interface Hunk {
  id: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  heading?: string;
  lines: DiffLine[];
}

export interface FileClassification {
  primaryCategory: FileCategory;
  categories: FileCategory[];
  language?: "typescript" | "javascript" | "rust" | "go" | "json" | "yaml" | "markdown" | "other";
}

export interface ChangedFile {
  oldPath?: string;
  newPath?: string;
  path: string;
  status: FileStatus;
  binary: boolean;
  oldMode?: string;
  newMode?: string;
  additions: number;
  deletions: number;
  hunks: Hunk[];
  classification: FileClassification;
}

export interface ParsedDiff {
  files: ChangedFile[];
  raw: string;
  warnings: string[];
  malformedError?: string;
}

export class DiffParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiffParseError";
  }
}
