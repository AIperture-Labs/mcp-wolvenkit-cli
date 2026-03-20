import { z } from "zod";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { getArchiveDir, getModDir } from "../utils/paths.js";
import { formatSuccess, formatError, formatCliResult } from "../utils/result.js";

export function registerArchiveTools(server: McpServer): void {
  server.tool(
    "unbundle_archive",
    "Extract files from a Cyberpunk 2077 .archive file. Use the wildcard filter to extract only specific files (e.g., '*.mesh' for meshes). Without a filter, extracts everything (can be very large).",
    {
      archive: z
        .string()
        .describe("Archive name (e.g., 'basegame_1_engine.archive') or full path"),
      outputDir: z.string().describe("Directory to extract files into"),
      wildcard: z
        .string()
        .optional()
        .describe("Wildcard filter (e.g., '*.mesh', '*.ent', 'base\\characters\\*')"),
    },
    async ({ archive, outputDir, wildcard }) => {
      try {
        const archivePath = archive.includes("/") || archive.includes("\\")
          ? archive
          : join(getArchiveDir(), archive);

        const args = ["unbundle", "-p", archivePath, "-o", outputDir];
        if (wildcard) args.push("-w", wildcard);

        const result = await runWolvenKit(args, { timeout: 120_000 });
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "pack_archive",
    "Pack a folder of REDengine files into a .archive file. The folder should contain the game file structure (e.g., base/characters/...).",
    {
      inputDir: z.string().describe("Directory containing REDengine files to pack"),
      outputPath: z
        .string()
        .optional()
        .describe("Output .archive file path (defaults to mod directory)"),
    },
    async ({ inputDir, outputPath }) => {
      try {
        const args = ["pack", "-p", inputDir];
        if (outputPath) args.push("-o", outputPath);

        const result = await runWolvenKit(args, { timeout: 120_000 });
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "archive_info",
    "Display information about an .archive file — lists all files contained in it with sizes. Use this to explore what's inside an archive before extracting.",
    {
      archive: z
        .string()
        .describe("Archive name (e.g., 'basegame_1_engine.archive') or full path"),
    },
    async ({ archive }) => {
      try {
        const archivePath = archive.includes("/") || archive.includes("\\")
          ? archive
          : join(getArchiveDir(), archive);

        const result = await runWolvenKit(["archive", archivePath], {
          timeout: 30_000,
        });
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "list_archives",
    "List all .archive files in the game's content directory. Useful for finding which archive contains specific game files.",
    {},
    async () => {
      try {
        const dir = getArchiveDir();
        const entries = await readdir(dir);
        const archives = entries
          .filter((f) => f.endsWith(".archive"))
          .sort();

        return formatSuccess(
          `Archives in ${dir} (${archives.length}):\n${archives.map((a) => `  - ${a}`).join("\n")}`
        );
      } catch (e) {
        return formatError(
          `Cannot read archive directory: ${e instanceof Error ? e.message : String(e)}`
        );
      }
    }
  );

  server.tool(
    "search_archives",
    "Search for files across ALL game archives by pattern. Finds which archive(s) contain files matching your query (e.g., 'katana', 'player', 'johnny'). Much faster than checking archives one by one.",
    {
      pattern: z
        .string()
        .describe("Search pattern — case-insensitive substring match (e.g., 'katana', 'saburo', 'v_sport')"),
      limit: z
        .number()
        .optional()
        .default(30)
        .describe("Max results to return (default: 30)"),
    },
    async ({ pattern, limit }) => {
      try {
        const dir = getArchiveDir();
        const entries = await readdir(dir);
        const archives = entries.filter((f) => f.endsWith(".archive")).sort();

        const lowerPattern = pattern.toLowerCase();
        const matches: Array<{ archive: string; file: string }> = [];

        for (const archive of archives) {
          if (matches.length >= limit) break;

          const archivePath = join(dir, archive);
          const result = await runWolvenKit(["archive", archivePath], {
            timeout: 30_000,
          });

          if (result.exitCode !== 0) continue;

          const lines = result.stdout.split("\n");
          for (const line of lines) {
            if (matches.length >= limit) break;
            if (line.toLowerCase().includes(lowerPattern)) {
              matches.push({ archive, file: line.trim() });
            }
          }
        }

        if (matches.length === 0) {
          return formatSuccess(`No files matching "${pattern}" found in ${archives.length} archives.`);
        }

        const grouped = new Map<string, string[]>();
        for (const m of matches) {
          const list = grouped.get(m.archive) ?? [];
          list.push(m.file);
          grouped.set(m.archive, list);
        }

        let output = `Found ${matches.length} file(s) matching "${pattern}":\n\n`;
        for (const [archive, files] of grouped) {
          output += `${archive}:\n${files.map((f) => `  ${f}`).join("\n")}\n\n`;
        }

        return formatSuccess(output.trimEnd());
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "list_installed_mods",
    "List all installed .archive mods in the game's mod directory, with file sizes.",
    {},
    async () => {
      try {
        const dir = getModDir();
        let entries: string[];
        try {
          entries = await readdir(dir);
        } catch {
          return formatSuccess(`Mod directory not found or empty: ${dir}`);
        }

        const archives = entries.filter((f) => f.endsWith(".archive")).sort();
        if (archives.length === 0) {
          return formatSuccess(`No mods installed in ${dir}`);
        }

        const { stat } = await import("node:fs/promises");
        const lines: string[] = [];
        for (const archive of archives) {
          try {
            const s = await stat(join(dir, archive));
            const sizeMB = (s.size / (1024 * 1024)).toFixed(1);
            lines.push(`  ${archive} (${sizeMB} MB)`);
          } catch {
            lines.push(`  ${archive} (size unknown)`);
          }
        }

        return formatSuccess(
          `Installed mods in ${dir} (${archives.length}):\n${lines.join("\n")}`
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "mod_conflicts",
    "Detect conflicts between installed mods — shows which mods modify the same game files. Run this before installing new mods to avoid issues.",
    {
      modsPath: z
        .string()
        .optional()
        .describe("Path to mods directory (defaults to game mod directory)"),
    },
    async ({ modsPath }) => {
      try {
        const dir = modsPath ?? getModDir();
        const result = await runWolvenKit(["conflicts", dir], {
          timeout: 60_000,
        });
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}
