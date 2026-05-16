import type { DiffSourceResult } from "./types";
import type { Intent } from "../types";
import { argumentError, inputError } from "../core/errors";

const MAX_GITHUB_DIFF_BYTES = 25 * 1024 * 1024;

export interface GithubPrRef {
  owner: string;
  repo: string;
  pullRequest: number;
}

export function parseGithubPullRequestUrl(value: string): GithubPrRef | undefined {
  try {
    const url = new URL(value);
    if (url.hostname !== "github.com") {
      return undefined;
    }
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 4 || parts[2] !== "pull") {
      return undefined;
    }
    const pullRequest = Number.parseInt(parts[3] ?? "", 10);
    if (!parts[0] || !parts[1] || !Number.isInteger(pullRequest) || pullRequest <= 0) {
      return undefined;
    }
    return {
      owner: parts[0],
      repo: parts[1],
      pullRequest
    };
  } catch {
    return undefined;
  }
}

export function parseRepoAndPr(repository: string, pullRequestValue: string | number): GithubPrRef {
  const parts = repository.split("/");
  const pullRequest = typeof pullRequestValue === "number" ? pullRequestValue : Number.parseInt(pullRequestValue, 10);
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw argumentError(`Invalid --repo value "${repository}". Expected owner/repo.`);
  }
  if (!Number.isInteger(pullRequest) || pullRequest <= 0) {
    throw argumentError(`Invalid --pr value "${pullRequestValue}". Expected a positive integer.`);
  }
  return {
    owner: parts[0],
    repo: parts[1],
    pullRequest
  };
}

export async function readGithubPrDiff(ref: GithubPrRef, intent: Intent): Promise<DiffSourceResult> {
  const url = `https://github.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/pull/${ref.pullRequest}.diff`;
  const token = process.env.PR_AUDIT_GITHUB_TOKEN ?? process.env.GITHUB_TOKEN;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github.v3.diff",
      "User-Agent": "pr-audit/0.1.0"
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      headers,
      signal: controller.signal
    });

    if (!response.ok) {
      throw inputError(
        `GitHub PR diff is unavailable (${response.status} ${response.statusText}). Use --diff, --base/--head, or run pr-audit inside a local checkout.`
      );
    }

    const contentLength = response.headers.get("content-length");
    if (contentLength && Number.parseInt(contentLength, 10) > MAX_GITHUB_DIFF_BYTES) {
      throw inputError(
        `GitHub PR diff is larger than ${MAX_GITHUB_DIFF_BYTES} bytes. Use --base/--head inside a local checkout to avoid truncated API output.`
      );
    }

    const rawDiff = await response.text();
    if (rawDiff.length > MAX_GITHUB_DIFF_BYTES) {
      throw inputError(
        `GitHub PR diff is larger than ${MAX_GITHUB_DIFF_BYTES} bytes. Use --base/--head inside a local checkout to avoid truncated API output.`
      );
    }

    const trimmed = rawDiff.trim();
    if (trimmed.length > 0 && !trimmed.startsWith("diff --git") && !trimmed.startsWith("--- ")) {
      throw inputError("GitHub response did not look like a unified diff. Use --diff or local git fallback.");
    }

    return {
      rawDiff,
      target: {
        type: "github-pr",
        repository: `${ref.owner}/${ref.repo}`,
        pullRequest: ref.pullRequest,
        intent,
        offline: false
      },
      limitations: []
    };
  } catch (error) {
    if (error instanceof Error && error.name === "PrAuditError") {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw inputError(`Unable to download GitHub PR diff: ${message}. Use --diff, --base/--head, or run pr-audit inside a local checkout.`);
  } finally {
    clearTimeout(timeout);
  }
}
