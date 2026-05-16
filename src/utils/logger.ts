export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface LoggerOptions {
  quiet?: boolean;
  debug?: boolean;
  progress?: boolean;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const write = (level: "debug" | "info" | "warn" | "error", message: string): void => {
    if (options.quiet) {
      return;
    }
    if (level === "debug" && !options.debug) {
      return;
    }
    if (level === "info" && options.progress === false) {
      return;
    }
    const prefix = level === "info" ? "pr-audit" : `pr-audit ${level}`;
    process.stderr.write(`${prefix}: ${message}\n`);
  };

  return {
    debug: (message) => write("debug", message),
    info: (message) => write("info", message),
    warn: (message) => write("warn", message),
    error: (message) => write("error", message)
  };
}
