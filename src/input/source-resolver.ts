import { existsSync } from "node:fs";
import type { Intent } from "../types";
import { argumentError } from "../core/errors";
import { readDiffFile } from "./diff-file-source";
import { parseGithubPullRequestUrl, parseRepoAndPr, readGithubPrDiff } from "./github-pr-source";
import { readLocalGitDiff } from "./local-git-source";
import type { DiffSourceResult, DiffStrategy } from "./types";

export interface SourceResolverOptions {
  target?: string;
  repo?: string;
  pr?: string;
  base?: string;
  head?: string;
  staged?: boolean;
  diff?: string;
  diffStrategy?: DiffStrategy;
  offline?: boolean;
  intent: Intent;
}

export async function resolveInputSource(options: SourceResolverOptions): Promise<DiffSourceResult> {
  const offline = options.offline === true;
  const wantsStaged = options.staged === true || options.diffStrategy === "staged";
  const targetPr = options.target ? parseGithubPullRequestUrl(options.target) : undefined;
  const targetFile = options.target && !targetPr && existsSync(options.target) ? options.target : undefined;

  if (options.target && !targetPr && !targetFile) {
    throw argumentError(`Target "${options.target}" is neither a GitHub PR URL nor an existing diff file.`);
  }

  if ((options.repo && !options.pr) || (!options.repo && options.pr)) {
    throw argumentError("--repo and --pr must be provided together.");
  }

  if (offline && (targetPr || (options.repo && options.pr))) {
    throw argumentError("--offline disables network input. Use --diff, --base/--head, --staged, or pr-audit demo without --live.");
  }

  if (options.head && !options.base && !wantsStaged) {
    throw argumentError("--head requires --base in v0.1.");
  }

  if (wantsStaged && (options.base || options.head || options.repo || options.pr || options.diff || targetPr || targetFile)) {
    throw argumentError("--staged cannot be combined with PR, --diff, --base, or --head input.");
  }

  if (options.staged && options.diffStrategy === "range") {
    throw argumentError("--staged is incompatible with --diff-strategy range.");
  }

  const sourceGroups = [
    targetPr ? "PR URL target" : undefined,
    targetFile ? "diff file target" : undefined,
    options.repo && options.pr ? "--repo/--pr" : undefined,
    options.diff ? "--diff" : undefined,
    wantsStaged ? "--staged" : undefined,
    options.base ? "--base/--head" : undefined
  ].filter(Boolean) as string[];

  if (sourceGroups.length === 0) {
    throw argumentError("No input source provided. Use a PR URL, --repo/--pr, --diff, --base/--head, or --staged.");
  }
  if (sourceGroups.length > 1) {
    throw argumentError(`Only one input source can be used per run. Conflicting sources: ${sourceGroups.join(", ")}.`);
  }

  if (targetPr) {
    return readGithubPrDiff(targetPr, options.intent);
  }
  if (options.repo && options.pr) {
    return readGithubPrDiff(parseRepoAndPr(options.repo, options.pr), options.intent);
  }
  if (targetFile) {
    return readDiffFile(targetFile, options.intent, offline);
  }
  if (options.diff) {
    return readDiffFile(options.diff, options.intent, offline);
  }
  if (wantsStaged) {
    return readLocalGitDiff({
      staged: true,
      strategy: "staged",
      intent: options.intent,
      offline
    });
  }
  return readLocalGitDiff({
    base: options.base,
    head: options.head ?? "HEAD",
    strategy: options.diffStrategy ?? "merge-base",
    intent: options.intent,
    offline
  });
}
