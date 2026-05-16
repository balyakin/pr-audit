export function utcNowIso(): string {
  const override = process.env.PR_AUDIT_NOW;
  if (override) {
    const date = new Date(override);
    if (!Number.isNaN(date.valueOf())) {
      return date.toISOString();
    }
  }
  return new Date().toISOString();
}
