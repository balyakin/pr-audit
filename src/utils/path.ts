export interface NormalizePathOptions {
  stripDiffPrefix?: boolean;
}

export function normalizePath(input: string, options: NormalizePathOptions = {}): string {
  let path = input.trim();
  if ((path.startsWith("\"") && path.endsWith("\"")) || (path.startsWith("'") && path.endsWith("'"))) {
    path = path.slice(1, -1);
  }
  path = decodeGitPath(path);
  path = path.replace(/\\/g, "/");
  if (options.stripDiffPrefix) {
    path = path.replace(/^(a|b)\//, "");
  }
  path = path.replace(/^\.\//, "");
  path = path.replace(/\/+/g, "/");
  return path;
}

export function stripDiffPrefix(path: string): string | undefined {
  const normalized = normalizePath(path, { stripDiffPrefix: true });
  if (normalized === "/dev/null" || normalized === "dev/null") {
    return undefined;
  }
  return normalized;
}

function decodeGitPath(input: string): string {
  if (!input.includes("\\") && !input.includes("\"")) {
    return input;
  }

  // Double-backslash must be replaced first so that \\n is decoded as backslash+n,
  // not as a newline character (which would happen if \n were processed first).
  return input
    .replace(/\\\\/g, "\0BACKSLASH\0")
    .replace(/\\"/g, "\"")
    .replace(/\\t/g, "\t")
    .replace(/\\n/g, "\n")
    .replace(/\\([0-7]{3})/g, (_match, octal: string) => {
      const code = Number.parseInt(octal, 8);
      return Number.isFinite(code) ? String.fromCharCode(code) : octal;
    })
    .replace(/\0BACKSLASH\0/g, "\\");
}

export function pathExt(path: string): string {
  const name = path.split("/").pop() ?? path;
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index).toLowerCase() : "";
}

export function dirname(path: string): string {
  const normalized = normalizePath(path);
  const index = normalized.lastIndexOf("/");
  return index >= 0 ? normalized.slice(0, index) : "";
}
