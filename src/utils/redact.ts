const PRIVATE_KEY_RE = /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----[\s\S]*?-----END \1-----/g;

const SECRET_ASSIGNMENT_RE =
  /\b([A-Z0-9_]*(?:TOKEN|SECRET|API[_-]?KEY|PASSWORD|PASSWD|PRIVATE[_-]?KEY|ACCESS[_-]?KEY)[A-Z0-9_]*)\b\s*[:=]\s*(['"]?)([A-Za-z0-9_./+=:@-]{12,})\2/gi;

const LONG_TOKEN_RE = /\b(?:ghp|gho|ghu|ghs|github_pat|sk|xox[baprs])-?[A-Za-z0-9_./+=-]{16,}\b/g;

export function redactSecrets(value: string): string {
  return value
    .replace(PRIVATE_KEY_RE, (_match, kind: string) => `[redacted ${kind.toLowerCase()}]`)
    .replace(SECRET_ASSIGNMENT_RE, (_match, key: string, quote: string, secret: string) => {
      return `${key}=${quote}${maskSecret(secret)}${quote}`;
    })
    .replace(LONG_TOKEN_RE, (token) => maskSecret(token));
}

export function maskSecret(secret: string): string {
  if (secret.length <= 8) {
    return "********";
  }
  const prefix = secret.slice(0, Math.min(4, Math.floor(secret.length / 4)));
  const suffix = secret.slice(-Math.min(4, Math.floor(secret.length / 4)));
  return `${prefix}********${suffix}`;
}

export function looksLikeSecret(value: string): boolean {
  return testStateless(PRIVATE_KEY_RE, value) || testStateless(SECRET_ASSIGNMENT_RE, value) || testStateless(LONG_TOKEN_RE, value);
}

export function resetSecretRegexesForTests(): void {
  PRIVATE_KEY_RE.lastIndex = 0;
  SECRET_ASSIGNMENT_RE.lastIndex = 0;
  LONG_TOKEN_RE.lastIndex = 0;
}

function testStateless(regex: RegExp, value: string): boolean {
  return new RegExp(regex.source, regex.flags.replace("g", "")).test(value);
}
