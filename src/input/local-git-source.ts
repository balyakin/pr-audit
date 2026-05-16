import type { DiffSourceResult, DiffStrategy } from "./types";
import type { Intent } from "../types";
import { execReadOnly } from "../utils/exec";
import { inputError } from "../core/errors";

export interface LocalGitOptions {
  base?: string;
  head?: string;
  staged?: boolean;
  strategy: DiffStrategy;
  cwd?: string;
  intent: Intent;
  offline: boolean;
}

export async function readLocalGitDiff(options: LocalGitOptions): Promise<DiffSourceResult> {
  const cwd = options.cwd ?? process.cwd();
  const head = options.head ?? "HEAD";
  try {
    let args: string[];
    let baseRef: string | undefined = options.base;
    let headRef: string | undefined = head;

    if (options.staged || options.strategy === "staged") {
      args = ["diff", "--cached", "--binary", "--unified=3"];
      baseRef = undefined;
      headRef = undefined;
    } else if (options.strategy === "range") {
      if (!options.base) {
        throw inputError("--base is required when using --diff-strategy range.");
      }
      args = ["diff", "--binary", "--unified=3", `${options.base}..${head}`];
    } else {
      if (!options.base) {
        throw inputError("--base is required for local git analysis in v0.1.");
      }
      const mergeBase = (await execReadOnly("git", ["merge-base", options.base, head], cwd)).stdout.trim();
      if (!mergeBase) {
        throw inputError(`Unable to find merge-base between ${options.base} and ${head}.`);
      }
      args = ["diff", "--binary", "--unified=3", mergeBase, head];
      baseRef = options.base;
      headRef = head;
    }

    const { stdout } = await execReadOnly("git", args, cwd);
    return {
      rawDiff: stdout,
      target: {
        type: "local-git",
        baseRef,
        headRef,
        intent: options.intent,
        offline: options.offline
      },
      limitations: []
    };
  } catch (error) {
    if (error instanceof Error && error.name === "PrAuditError") {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw inputError(`Unable to read local git diff: ${message}`);
  }
}
