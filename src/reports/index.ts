import type { AuditReport } from "../types";
import { renderJsonReport } from "./json";
import { renderMarkdownReport } from "./markdown";
import { renderOnelineReport } from "./oneline";
import { renderTableReport } from "./table";

export type ReportFormat = "table" | "markdown" | "json" | "oneline";
export type RequestedReportFormat = ReportFormat | "sarif" | "html";

export function renderReport(report: AuditReport, format: ReportFormat): string {
  switch (format) {
    case "json":
      return renderJsonReport(report);
    case "markdown":
      return renderMarkdownReport(report);
    case "oneline":
      return renderOnelineReport(report);
    case "table":
      return renderTableReport(report);
  }
}

export function assertSupportedReportFormat(format: string): asserts format is ReportFormat {
  if (format === "sarif" || format === "html") {
    throw new Error(`Format "${format}" is not supported in this version.`);
  }
  if (!["table", "markdown", "json", "oneline"].includes(format)) {
    throw new Error(`Unknown report format "${format}".`);
  }
}
