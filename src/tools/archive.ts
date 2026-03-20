import { z } from "zod";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { getArchiveDir } from "../utils/paths.js";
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
}
