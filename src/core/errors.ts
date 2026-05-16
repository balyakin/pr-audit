export class PrAuditError extends Error {
  constructor(
    message: string,
    public readonly exitCode: number
  ) {
    super(message);
    this.name = "PrAuditError";
  }
}

export function argumentError(message: string): PrAuditError {
  return new PrAuditError(message, 2);
}

export function inputError(message: string): PrAuditError {
  return new PrAuditError(message, 3);
}

export function internalError(message: string): PrAuditError {
  return new PrAuditError(message, 4);
}

export function reportError(message: string): PrAuditError {
  return new PrAuditError(message, 5);
}
