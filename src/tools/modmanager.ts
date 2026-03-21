import { z } from "zod";
import { readdir, copyFile, mkdir, stat, readFile, rm } from "node:fs/promises";
import { join, basename } from "node:path";
import { execFile } from "node:child_process";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { getArchiveDir, getModDir } from "../utils/paths.js";
import { formatSuccess, formatError, formatCliResult } from "../utils/result.js";

export function registerModManagerTools(server: McpServer): void {
  server.tool(
    "backup_archive",
    "Create a backup of a game archive or mod archive before modifying it. Copies to a .bak file alongside the original.",
    {
      archivePath: z.string().describe("Path to the archive file to backup"),
    },
    async ({ archivePath }) => {
      try {
        const backupPath = archivePath + ".bak";
        await copyFile(archivePath, backupPath);
        const s = await stat(backupPath);
        const sizeMB = (s.size / (1024 * 1024)).toFixed(1);
        return formatSuccess(`Backup created: ${backupPath} (${sizeMB} MB)`);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "restore_archive",
    "Restore a game archive from its .bak backup file.",
    {
      archivePath: z.string().describe("Path to the archive file to restore"),
    },
    async ({ archivePath }) => {
      try {
        const backupPath = archivePath + ".bak";
        try {
          await stat(backupPath);
        } catch {
          return formatError(`No backup found at ${backupPath}`);
        }
        await copyFile(backupPath, archivePath);
        return formatSuccess(`Restored ${archivePath} from backup`);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "compare_archives",
    "Compare a mod archive against the original game archive. Shows which files are added, removed, or modified.",
    {
      modArchive: z.string().describe("Path to the mod archive"),
      originalArchive: z
        .string()
        .optional()
        .describe("Path to original archive (auto-detected from game dir if same name)"),
    },
    async ({ modArchive, originalArchive }) => {
      try {
        const modName = basename(modArchive);
        const origPath = originalArchive ?? join(getArchiveDir(), modName);

        const [modResult, origResult] = await Promise.all([
          runWolvenKit(["archive", modArchive], { timeout: 30_000 }),
          runWolvenKit(["archive", origPath], { timeout: 30_000 }),
        ]);

        if (modResult.exitCode !== 0) return formatError(`Cannot read mod archive: ${modResult.stderr}`);

        const modFiles = new Set(modResult.stdout.split("\n").map((l) => l.trim()).filter(Boolean));
        const origFiles = new Set(
          origResult.exitCode === 0
            ? origResult.stdout.split("\n").map((l) => l.trim()).filter(Boolean)
            : []
        );

        const added = [...modFiles].filter((f) => !origFiles.has(f));
        const removed = [...origFiles].filter((f) => !modFiles.has(f));
        const shared = [...modFiles].filter((f) => origFiles.has(f));

        let output = `Comparison: ${modName}\n`;
        output += `  Mod files: ${modFiles.size}\n`;
        output += `  Original files: ${origFiles.size}\n\n`;

        if (added.length > 0) {
          output += `ADDED (${added.length}):\n${added.slice(0, 50).map((f) => `  + ${f}`).join("\n")}\n\n`;
        }
        if (removed.length > 0) {
          output += `REMOVED (${removed.length}):\n${removed.slice(0, 50).map((f) => `  - ${f}`).join("\n")}\n\n`;
        }
        output += `SHARED/MODIFIED: ${shared.length} files`;

        return formatSuccess(output);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "merge_archives",
    "Merge multiple archive source directories into a single .archive file.",
    {
      inputDirs: z.array(z.string()).describe("Array of directories to merge"),
      outputPath: z.string().describe("Output .archive file path"),
    },
    async ({ inputDirs, outputPath }) => {
      try {
        const results: string[] = [];
        for (const dir of inputDirs) {
          const result = await runWolvenKit(["pack", "-p", dir, "-o", outputPath], {
            timeout: 120_000,
          });
          results.push(`${dir}: ${result.exitCode === 0 ? "OK" : result.stderr}`);
        }
        return formatSuccess(`Merge results:\n${results.join("\n")}`);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "install_mod_from_url",
    "Download and install a mod archive from a direct URL. Downloads to the game's mod directory. Only supports direct download links (not Nexus pages).",
    {
      url: z.string().describe("Direct download URL for the .archive file"),
      filename: z
        .string()
        .optional()
        .describe("Output filename (auto-detected from URL if omitted)"),
    },
    async ({ url, filename }) => {
      try {
        const modDir = getModDir();
        await mkdir(modDir, { recursive: true });

        const name = filename ?? (basename(new URL(url).pathname) || "downloaded_mod.archive");
        const outputPath = join(modDir, name);

        await new Promise<void>((resolve, reject) => {
          execFile("curl", ["-sL", "-o", outputPath, url], { timeout: 120_000 }, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });

        const s = await stat(outputPath);
        return formatSuccess(`Downloaded ${name} (${(s.size / (1024 * 1024)).toFixed(1)} MB) to ${modDir}`);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}
