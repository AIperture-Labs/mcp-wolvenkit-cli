export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  duration: number;
}

export function formatSuccess(text: string): {
  content: Array<{ type: "text"; text: string }>;
} {
  return { content: [{ type: "text", text }] };
}

export function formatError(message: string): {
  content: Array<{ type: "text"; text: string }>;
  isError: boolean;
} {
  return {
    content: [{ type: "text", text: `Error: ${message}` }],
    isError: true,
  };
}

export function formatCliResult(result: CliResult): {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
} {
  if (result.exitCode !== 0) {
    const errMsg = result.stderr || result.stdout || `Exit code ${result.exitCode}`;
    return formatError(errMsg.trim());
  }
  return formatSuccess(result.stdout.trim() || "(no output)");
}
