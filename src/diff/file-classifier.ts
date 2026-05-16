import type { ChangedFile, FileCategory, FileClassification } from "./model";
import { normalizePath, pathExt } from "../utils/path";

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".zip",
  ".gz",
  ".tgz",
  ".bz2",
  ".xz",
  ".7z",
  ".wasm",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".mp4",
  ".mov",
  ".mp3",
  ".wav",
  ".jar",
  ".class",
  ".exe",
  ".dll",
  ".so",
  ".dylib"
]);

const DEPENDENCY_FILES = new Set([
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "Cargo.toml",
  "Cargo.lock",
  "go.mod",
  "go.sum",
  "requirements.txt",
  "poetry.lock",
  "pyproject.toml"
]);

const CONFIG_FILE_RE =
  /(^|\/)(Dockerfile|docker-compose\.ya?ml|tsconfig[^/]*\.json|eslint\.config\.[cm]?[jt]s|\.eslintrc(?:\..+)?|vitest\.config\.[cm]?[jt]s|jest\.config\.[cm]?[jt]s|rollup\.config\.[cm]?[jt]s|webpack\.config\.[cm]?[jt]s|vite\.config\.[cm]?[jt]s|babel\.config\.[cm]?[jt]s|\.prettierrc(?:\..+)?|rustfmt\.toml|clippy\.toml)$/i;

const PRIMARY_PRIORITY: FileCategory[] = [
  "binary",
  "vendor",
  "generated",
  "dependency",
  "config",
  "test",
  "docs",
  "production"
];

export function classifyFile(pathInput: string, binary = false, sampleText = ""): FileClassification {
  const path = normalizePath(pathInput);
  const lower = path.toLowerCase();
  const base = path.split("/").pop() ?? path;
  const ext = pathExt(path);
  const categories = new Set<FileCategory>();

  if (binary || BINARY_EXTENSIONS.has(ext)) {
    categories.add("binary");
  }
  if (/^vendor\/|\/vendor\/|^third_party\/|\/third_party\/|^third-party\/|\/third-party\//.test(lower)) {
    categories.add("vendor");
  }
  if (
    /(^|\/)(dist|build|coverage|target|generated|gen)(\/|$)/.test(lower) ||
    /\.generated\./i.test(path) ||
    /\.gen\./i.test(path) ||
    /\.min\.(js|css)$/i.test(path) ||
    /(@generated|automatically generated|code generated|do not edit)/i.test(sampleText.slice(0, 2000))
  ) {
    categories.add("generated");
  }
  if (DEPENDENCY_FILES.has(base)) {
    categories.add("dependency");
  }
  if (/^\.github\/|\/\.github\//.test(lower) || CONFIG_FILE_RE.test(path)) {
    categories.add("config");
  }
  if (
    /(^|\/)(__tests__|tests?|spec)(\/|$)/i.test(path) ||
    /\.(test|spec)\.[cm]?[jt]sx?$/i.test(path) ||
    /_test\.go$/i.test(path) ||
    /(^|\/)test_.*\.py$/i.test(path) ||
    /\.snap$/i.test(path)
  ) {
    categories.add("test");
  }
  if (/^(readme|changelog|contributing|security|code_of_conduct|license)(\.[^.]+)?$/i.test(base) || /^docs\//i.test(path) || /\.mdx?$/i.test(path)) {
    categories.add("docs");
  }
  if (categories.size === 0) {
    categories.add("production");
  }

  const categoryList = [...categories].sort((left, right) => PRIMARY_PRIORITY.indexOf(left) - PRIMARY_PRIORITY.indexOf(right));
  return {
    primaryCategory: categoryList[0] ?? "production",
    categories: categoryList,
    language: detectLanguage(path)
  };
}

export function classifyChangedFiles(files: ChangedFile[]): ChangedFile[] {
  return files.map((file) => {
    const sample = file.hunks
      .flatMap((hunk) => hunk.lines.slice(0, 20).map((line) => line.content))
      .join("\n");
    return {
      ...file,
      classification: classifyFile(file.path, file.binary, sample)
    };
  });
}

function detectLanguage(path: string): FileClassification["language"] {
  const lower = path.toLowerCase();
  if (/(\.d\.[cm]?ts|\.tsx?|\.mts|\.cts)$/.test(lower)) return "typescript";
  if (/\.[cm]?jsx?$/.test(lower)) return "javascript";
  if (/\.rs$/.test(lower)) return "rust";
  if (/\.go$/.test(lower)) return "go";
  if (/\.json$/.test(lower)) return "json";
  if (/\.ya?ml$/.test(lower)) return "yaml";
  if (/\.mdx?$/.test(lower)) return "markdown";
  return "other";
}
