import { z } from "zod";
import { readFile } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { checkCliAvailable, getCliCommand, runWolvenKit } from "../cli.js";
import { getGameDir, getArchiveDir, getModDir } from "../utils/paths.js";
import { formatSuccess, formatError } from "../utils/result.js";

export function registerInfoTools(server: McpServer): void {
  server.tool(
    "wolvenkit_status",
    "Check WolvenKit CLI availability, version, and configured paths. Works without the game running — useful for verifying the setup.",
    {},
    async () => {
      try {
        const cli = await checkCliAvailable();

        const status = {
          cli: {
            command: getCliCommand(),
            available: cli.available,
            version: cli.version ?? null,
            error: cli.error ?? null,
          },
          paths: {
            gameDir: getGameDir(),
            archiveDir: getArchiveDir(),
            modDir: getModDir(),
          },
        };

        return formatSuccess(JSON.stringify(status, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "hash_value",
    "Compute a FNV1a64 hash for a game path string. Useful for working with hashed file references in REDengine.",
    {
      input: z.string().describe("String to hash (e.g., a game file path)"),
    },
    async ({ input }) => {
      try {
        const { runWolvenKit } = await import("../cli.js");
        const result = await runWolvenKit(["hash", input], {
          timeout: 10_000,
          convertPaths: false,
        });

        if (result.exitCode !== 0) {
          return formatError(result.stderr || result.stdout);
        }

        return formatSuccess(result.stdout.trim());
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "diff_files",
    "Compare two REDengine files by converting both to JSON and showing the differences. Useful for understanding what a mod changes vs the original game file.",
    {
      fileA: z.string().describe("Path to original REDengine file"),
      fileB: z.string().describe("Path to modified REDengine file"),
    },
    async ({ fileA, fileB }) => {
      try {
        // Convert both files to JSON
        await runWolvenKit(["convert", "serialize", "-p", fileA], { timeout: 30_000 });
        await runWolvenKit(["convert", "serialize", "-p", fileB], { timeout: 30_000 });

        const jsonA = fileA + ".json";
        const jsonB = fileB + ".json";

        let contentA: string, contentB: string;
        try {
          contentA = await readFile(jsonA, "utf-8");
        } catch {
          return formatError(`Cannot read converted file: ${jsonA}`);
        }
        try {
          contentB = await readFile(jsonB, "utf-8");
        } catch {
          return formatError(`Cannot read converted file: ${jsonB}`);
        }

        let parsedA: Record<string, unknown>, parsedB: Record<string, unknown>;
        try {
          parsedA = JSON.parse(contentA);
          parsedB = JSON.parse(contentB);
        } catch {
          return formatError("Failed to parse converted JSON files");
        }

        const diffs = findDiffs(parsedA, parsedB, "");

        if (diffs.length === 0) {
          return formatSuccess("Files are identical.");
        }

        const output = diffs.slice(0, 100).map((d) => {
          if (d.type === "changed") {
            return `CHANGED ${d.path}:\n  - ${truncate(String(d.oldVal), 120)}\n  + ${truncate(String(d.newVal), 120)}`;
          } else if (d.type === "added") {
            return `ADDED ${d.path}: ${truncate(String(d.newVal), 120)}`;
          } else {
            return `REMOVED ${d.path}: ${truncate(String(d.oldVal), 120)}`;
          }
        });

        let result = `${diffs.length} difference(s) found:\n\n${output.join("\n\n")}`;
        if (diffs.length > 100) {
          result += `\n\n... and ${diffs.length - 100} more`;
        }

        return formatSuccess(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

interface Diff {
  type: "changed" | "added" | "removed";
  path: string;
  oldVal?: unknown;
  newVal?: unknown;
}

function findDiffs(a: unknown, b: unknown, path: string, maxDepth = 8): Diff[] {
  if (maxDepth <= 0) {
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      return [{ type: "changed", path: path || "/", oldVal: "[deep]", newVal: "[deep]" }];
    }
    return [];
  }

  if (a === b) return [];

  if (typeof a !== typeof b || a === null || b === null) {
    return [{ type: "changed", path: path || "/", oldVal: a, newVal: b }];
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    const diffs: Diff[] = [];
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen && diffs.length < 200; i++) {
      if (i >= a.length) {
        diffs.push({ type: "added", path: `${path}[${i}]`, newVal: b[i] });
      } else if (i >= b.length) {
        diffs.push({ type: "removed", path: `${path}[${i}]`, oldVal: a[i] });
      } else {
        diffs.push(...findDiffs(a[i], b[i], `${path}[${i}]`, maxDepth - 1));
      }
    }
    return diffs;
  }

  if (typeof a === "object" && typeof b === "object") {
    const diffs: Diff[] = [];
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const allKeys = new Set([...Object.keys(aObj), ...Object.keys(bObj)]);

    for (const key of allKeys) {
      if (diffs.length >= 200) break;
      const p = `${path}.${key}`;
      if (!(key in aObj)) {
        diffs.push({ type: "added", path: p, newVal: bObj[key] });
      } else if (!(key in bObj)) {
        diffs.push({ type: "removed", path: p, oldVal: aObj[key] });
      } else {
        diffs.push(...findDiffs(aObj[key], bObj[key], p, maxDepth - 1));
      }
    }
    return diffs;
  }

  return [{ type: "changed", path: path || "/", oldVal: a, newVal: b }];
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + "..." : s;
}
