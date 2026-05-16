import type { AuditTarget } from "../types";

export interface DiffSourceResult {
  rawDiff: string;
  target: AuditTarget;
  limitations: string[];
}

export type DiffStrategy = "merge-base" | "range" | "staged";
