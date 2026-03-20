import { z } from "zod";
import { mkdir, readdir, stat, copyFile } from "node:fs/promises";
import { join, basename } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { getModDir } from "../utils/paths.js";
import { formatSuccess, formatError, formatCliResult } from "../utils/result.js";

export function registerProjectTools(server: McpServer): void {
  server.tool(
    "create_mod_project",
    "Create a WolvenKit mod project directory structure. Sets up the standard folder layout for a Cyberpunk 2077 mod.",
    {
      projectDir: z.string().describe("Directory to create the project in"),
      modName: z.string().describe("Name of the mod"),
    },
    async ({ projectDir, modName }) => {
      try {
        const dirs = [
          join(projectDir, "source", "archive"),
          join(projectDir, "source", "raw"),
          join(projectDir, "source", "resources"),
          join(projectDir, "packed"),
        ];

        for (const dir of dirs) {
          await mkdir(dir, { recursive: true });
        }

        return formatSuccess(
          `Mod project "${modName}" created at ${projectDir}\n\nStructure:\n` +
            `  source/archive/ — REDengine files (.mesh, .ent, .mi, etc.)\n` +
            `  source/raw/     — Raw files (textures, models for import)\n` +
            `  source/resources/ — Additional resources\n` +
            `  packed/         — Built .archive output`
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "build_mod",
    "Build a mod by packing the source/archive directory into a .archive file and optionally installing it to the game's mod directory.",
    {
      projectDir: z
        .string()
        .describe("Path to the mod project directory"),
      install: z
        .boolean()
        .optional()
        .default(false)
        .describe("Copy the built archive to the game's mod directory (default: false)"),
    },
    async ({ projectDir, install }) => {
      try {
        const archiveSource = join(projectDir, "source", "archive");
        const packedDir = join(projectDir, "packed");

        await mkdir(packedDir, { recursive: true });

        const result = await runWolvenKit(
          ["pack", "-p", archiveSource, "-o", packedDir],
          { timeout: 120_000 }
        );

        if (result.exitCode !== 0) {
          return formatCliResult(result);
        }

        let output = `Build complete.\n${result.stdout}`;

        if (install) {
          const modDest = getModDir();
          await mkdir(modDest, { recursive: true });

          const packed = await readdir(packedDir);
          const archives = packed.filter((f) => f.endsWith(".archive"));

          for (const archive of archives) {
            await copyFile(
              join(packedDir, archive),
              join(modDest, archive)
            );
          }

          output += `\n\nInstalled ${archives.length} archive(s) to ${modDest}`;
        }

        return formatSuccess(output);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "list_project_files",
    "List files in a WolvenKit mod project, organized by directory.",
    {
      projectDir: z.string().describe("Path to the mod project directory"),
    },
    async ({ projectDir }) => {
      try {
        const sections: string[] = [];

        const scanDir = async (dir: string, label: string) => {
          try {
            const files = await listFilesRecursive(dir);
            if (files.length > 0) {
              sections.push(`${label} (${files.length} files):\n${files.map((f) => `  - ${f}`).join("\n")}`);
            }
          } catch {
            // Directory doesn't exist
          }
        };

        await scanDir(join(projectDir, "source", "archive"), "Archive files");
        await scanDir(join(projectDir, "source", "raw"), "Raw files");
        await scanDir(join(projectDir, "packed"), "Packed archives");

        return formatSuccess(
          sections.length > 0
            ? sections.join("\n\n")
            : "Empty project — no files found"
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

async function listFilesRecursive(
  dir: string,
  prefix = ""
): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(join(dir, entry.name), relPath)));
    } else {
      files.push(relPath);
    }
  }

  return files;
}
