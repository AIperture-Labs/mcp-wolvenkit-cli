import { execFile } from "node:child_process";
import type { CliResult } from "./utils/result.js";
import { toWindowsPath } from "./utils/paths.js";

const DEFAULT_TIMEOUT = 60_000; // 60s

const cliCommand = process.env.WOLVENKIT_CLI ?? "cp77tools";

export function getCliCommand(): string {
  return cliCommand;
}

export async function runWolvenKit(
  args: string[],
  options?: { timeout?: number; convertPaths?: boolean }
): Promise<CliResult> {
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;

  // Convert WSL paths to Windows paths for the CLI
  const winArgs = options?.convertPaths !== false
    ? args.map((arg) => {
        if (arg.startsWith("/mnt/")) {
          return toWindowsPath(arg);
        }
        return arg;
      })
    : args;

  const start = Date.now();

  return new Promise<CliResult>((resolve) => {
    // Use cmd.exe to run the dotnet global tool from WSL2
    const child = execFile(
      "cmd.exe",
      ["/c", cliCommand, ...winArgs],
      {
        timeout,
        maxBuffer: 50 * 1024 * 1024, // 50MB buffer for large outputs
        encoding: "utf-8",
      },
      (error, stdout, stderr) => {
        const duration = Date.now() - start;
        const exitCode = error?.code
          ? typeof error.code === "number"
            ? error.code
            : 1
          : 0;

        resolve({
          exitCode: error && !stdout ? (exitCode || 1) : 0,
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          duration,
        });
      }
    );
  });
}

export async function checkCliAvailable(): Promise<{
  available: boolean;
  version?: string;
  error?: string;
}> {
  try {
    const result = await runWolvenKit(["--version"], {
      timeout: 10_000,
      convertPaths: false,
    });
    if (result.exitCode === 0 && result.stdout) {
      return { available: true, version: result.stdout.trim() };
    }
    return { available: false, error: result.stderr || "Unknown error" };
  } catch (e) {
    return {
      available: false,
      error: `CLI not found: ${e instanceof Error ? e.message : String(e)}. Install with: dotnet tool install -g WolvenKit.CLI`,
    };
  }
}
