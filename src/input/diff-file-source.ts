import { readFile } from "node:fs/promises";
import type { DiffSourceResult } from "./types";
import type { Intent } from "../types";
import { inputError } from "../core/errors";

export async function readDiffFile(path: string, intent: Intent, offline: boolean): Promise<DiffSourceResult> {
  try {
    const rawDiff = await readFile(path, "utf8");
    return {
      rawDiff,
      target: {
        type: "diff-file",
        intent,
        offline
      },
      limitations: []
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw inputError(`Unable to read diff file "${path}": ${message}`);
  }
}
