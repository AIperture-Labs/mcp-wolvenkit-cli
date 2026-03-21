import { z } from "zod";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, extname } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { checkCliAvailable, getCliCommand, runWolvenKit } from "../cli.js";
import { getGameDir, getArchiveDir, getModDir } from "../utils/paths.js";
import { formatSuccess, formatError, formatCliResult } from "../utils/result.js";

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
    "find_by_hash",
    "Search for a game file by its FNV1a64 hash value. Useful when you have a hash from crash logs or game data and need to find the corresponding file.",
    {
      hash: z.string().describe("Hash value to search for (decimal or hex)"),
    },
    async ({ hash }) => {
      try {
        const result = await runWolvenKit(["hash", hash], {
          timeout: 10_000,
          convertPaths: false,
        });
        return result.exitCode === 0
          ? formatSuccess(result.stdout.trim())
          : formatError(result.stderr || result.stdout);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "analyze_performance",
    "Estimate performance impact of a mod project by analyzing mesh vertex counts, texture memory, and file counts. Helps identify heavy assets.",
    {
      projectDir: z.string().describe("Mod project directory"),
    },
    async ({ projectDir }) => {
      try {
        const archiveDir = join(projectDir, "source", "archive");
        const files = await listAllFiles(archiveDir);

        const stats = {
          meshes: 0,
          textures: 0,
          entities: 0,
          materials: 0,
          other: 0,
          totalSizeMB: 0,
          largeMeshes: [] as string[],
          largeTextures: [] as string[],
        };

        for (const file of files) {
          const ext = extname(file);
          const fullPath = join(archiveDir, file);
          let size = 0;
          try {
            const s = await stat(fullPath);
            size = s.size;
            stats.totalSizeMB += size;
          } catch { continue; }

          const sizeMB = size / (1024 * 1024);

          switch (ext) {
            case ".mesh":
              stats.meshes++;
              if (sizeMB > 5) stats.largeMeshes.push(`${file} (${sizeMB.toFixed(1)}MB)`);
              break;
            case ".xbm":
              stats.textures++;
              if (sizeMB > 2) stats.largeTextures.push(`${file} (${sizeMB.toFixed(1)}MB)`);
              break;
            case ".ent": stats.entities++; break;
            case ".mi": case ".mt": stats.materials++; break;
            default: stats.other++; break;
          }
        }

        stats.totalSizeMB /= (1024 * 1024);

        let output = `Performance Analysis for ${projectDir}:\n\n`;
        output += `Asset counts:\n`;
        output += `  Meshes: ${stats.meshes}\n`;
        output += `  Textures: ${stats.textures}\n`;
        output += `  Entities: ${stats.entities}\n`;
        output += `  Materials: ${stats.materials}\n`;
        output += `  Other: ${stats.other}\n`;
        output += `  Total size: ${stats.totalSizeMB.toFixed(1)} MB\n`;

        if (stats.largeMeshes.length > 0) {
          output += `\nLarge meshes (>5MB, may impact performance):\n${stats.largeMeshes.map((m) => `  ${m}`).join("\n")}\n`;
        }
        if (stats.largeTextures.length > 0) {
          output += `\nLarge textures (>2MB, high VRAM usage):\n${stats.largeTextures.map((t) => `  ${t}`).join("\n")}\n`;
        }

        return formatSuccess(output);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "decompile_script",
    "Search for .reds (REDscript) or .script files in game archives. These contain game logic scripts.",
    {
      pattern: z.string().optional().default("").describe("Filter by name pattern"),
      limit: z.number().optional().default(30).describe("Max results"),
    },
    async ({ pattern, limit }) => {
      try {
        const dir = getArchiveDir();
        const archives = (await readdir(dir)).filter((f) => f.endsWith(".archive")).sort();
        const matches: string[] = [];
        const lowerPattern = pattern.toLowerCase();

        for (const archive of archives) {
          if (matches.length >= limit) break;
          const result = await runWolvenKit(["archive", join(dir, archive)], { timeout: 30_000 });
          if (result.exitCode !== 0) continue;

          for (const line of result.stdout.split("\n")) {
            if (matches.length >= limit) break;
            const trimmed = line.trim();
            if ((trimmed.endsWith(".reds") || trimmed.endsWith(".script") || trimmed.endsWith(".ws")) &&
                (!lowerPattern || trimmed.toLowerCase().includes(lowerPattern))) {
              matches.push(`${archive}: ${trimmed}`);
            }
          }
        }

        return formatSuccess(
          matches.length > 0
            ? `Script files found (${matches.length}):\n${matches.map((m) => `  ${m}`).join("\n")}`
            : "No script files found"
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "generate_xlmap",
    "Generate an ArchiveXL resource mapping YAML template. ArchiveXL is used for adding new resources (items, appearances) to the game.",
    {
      modName: z.string().describe("Mod name for the mapping"),
      resources: z
        .array(z.string())
        .optional()
        .describe("List of game file paths to include in the mapping"),
    },
    async ({ modName, resources }) => {
      try {
        let yaml = `# ArchiveXL Resource Mapping\n# Mod: ${modName}\n\n`;

        if (resources && resources.length > 0) {
          yaml += `localization:\n  onscreens:\n    en-us: ${modName}_localization.json\n\n`;
          yaml += `factories:\n`;
          for (const res of resources) {
            if (res.endsWith(".ent")) {
              yaml += `  - ${res} # entity\n`;
            }
          }
          yaml += `\nappearances:\n`;
          for (const res of resources) {
            if (res.endsWith(".app")) {
              yaml += `  - ${res} # appearance\n`;
            }
          }
        } else {
          yaml += `# Add your resource mappings here\nlocalization:\n  onscreens:\n    en-us: ${modName}_localization.json\n\nfactories:\n  # - base/your/entity.ent\n\nappearances:\n  # - base/your/appearance.app\n`;
        }

        return formatSuccess(yaml);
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

async function listAllFiles(dir: string, prefix = ""): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await listAllFiles(join(dir, entry.name), rel)));
    else files.push(rel);
  }
  return files;
}
