export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, cause?: unknown): void;
  highlight(message: string): void;
}

export function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function line(level: string, message: string): string {
  return `${new Date().toISOString()} ${level} ${message}`;
}

export function createConsoleLogger(): Logger {
  return {
    info(message) {
      console.log(line('INFO ', message));
    },
    warn(message) {
      console.error(line('WARN ', message));
    },
    error(message, cause) {
      let text = message;
      if (cause !== undefined) {
        text += `: ${cause instanceof Error ? cause.message : safeStringify(cause)}`;
      }
      console.error(line('ERROR', text));
    },
    highlight(message) {
      console.log(line('>>>>>', message));
    },
  };
}
