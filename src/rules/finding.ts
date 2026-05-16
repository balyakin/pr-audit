import type { ChangedFile, DiffLine, Hunk } from "../diff/model";
import type { Confidence, Evidence, Finding, Severity } from "../types";
import { sha256Short, normalizeEvidenceText } from "../utils/hash";
import { redactSecrets } from "../utils/redact";

export interface CreateFindingInput {
  ruleId: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  file: ChangedFile;
  hunk?: Hunk;
  line?: DiffLine;
  startLine?: number;
  endLine?: number;
  message: string;
  evidence: Evidence[];
  recommendation?: string;
  tags: string[];
}

export function createFinding(input: CreateFindingInput): Finding {
  const evidence = input.evidence.map((item) => ({
    ...item,
    text: redactSecrets(item.text),
    before: item.before ? redactSecrets(item.before) : item.before,
    after: item.after ? redactSecrets(item.after) : item.after,
    contextBefore: item.contextBefore?.map(redactSecrets),
    contextAfter: item.contextAfter?.map(redactSecrets)
  }));

  const startLine =
    input.startLine ??
    input.line?.newLine ??
    findNearestNewLine(input.hunk, input.line?.oldLine) ??
    input.hunk?.newStart;

  const fingerprintSeed = [
    input.ruleId,
    input.file.path,
    hunkStableContext(input.hunk),
    evidence.map((item) => normalizeEvidenceText(`${item.kind}:${item.text}:${item.before ?? ""}:${item.after ?? ""}`)).join("|")
  ].join("\0");
  const fingerprint = sha256Short(fingerprintSeed, 20);

  return {
    id: `${input.ruleId}:${fingerprint}`,
    ruleId: input.ruleId,
    title: input.title,
    severity: input.severity,
    confidence: input.confidence,
    file: input.file.path,
    startLine,
    endLine: input.endLine ?? startLine,
    hunkId: input.hunk?.id,
    message: input.message,
    evidence,
    recommendation: input.recommendation,
    tags: input.tags,
    fingerprint
  };
}

function hunkStableContext(hunk: Hunk | undefined): string {
  if (!hunk) {
    return "file";
  }
  if (hunk.heading) {
    return normalizeEvidenceText(hunk.heading);
  }
  const context = hunk.lines
    .filter((line) => line.type === "context")
    .slice(0, 6)
    .map((line) => normalizeEvidenceText(line.content))
    .filter(Boolean)
    .join("|");
  return context || "hunk";
}

function findNearestNewLine(hunk: Hunk | undefined, oldLine: number | undefined): number | undefined {
  if (!hunk || oldLine === undefined) {
    return undefined;
  }

  let nearest: number | undefined;
  for (const line of hunk.lines) {
    if (line.newLine !== undefined) {
      nearest = line.newLine;
    }
    if (line.oldLine !== undefined && line.oldLine >= oldLine) {
      return nearest ?? line.newLine;
    }
  }
  return nearest;
}
