import { z } from "zod";
import { mkdir, readdir, stat, copyFile, readFile, writeFile } from "node:fs/promises";
import { join, basename, dirname, extname } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { getModDir, getArchiveDir } from "../utils/paths.js";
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
  server.tool(
    "copy_to_project",
    "Extract a game file directly into a mod project's source/archive directory. One-step shortcut for unbundle + copy. Maintains the game path structure.",
    {
      gamePath: z.string().describe("Game file path (e.g., 'base\\characters\\...\\something.mesh')"),
      projectDir: z.string().describe("Mod project directory"),
    },
    async ({ gamePath, projectDir }) => {
      try {
        const archiveDir = getArchiveDir();
        const outputDir = join(projectDir, "source", "archive");
        await mkdir(outputDir, { recursive: true });

        const archives = (await readdir(archiveDir)).filter((f) => f.endsWith(".archive")).sort();
        const lowerPath = gamePath.toLowerCase().replace(/\//g, "\\");

        for (const archive of archives) {
          const info = await runWolvenKit(["archive", join(archiveDir, archive)], { timeout: 30_000 });
          if (info.exitCode !== 0) continue;

          const found = info.stdout.split("\n").some((l) => l.toLowerCase().includes(lowerPath));
          if (!found) continue;

          const result = await runWolvenKit(
            ["unbundle", "-p", join(archiveDir, archive), "-o", outputDir, "-w", gamePath],
            { timeout: 60_000 }
          );

          if (result.exitCode === 0) {
            return formatSuccess(`Extracted ${gamePath} from ${archive} to ${outputDir}`);
          }
        }

        return formatError(`File "${gamePath}" not found in any archive`);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "validate_mod",
    "Validate a mod project: check directory structure, verify files exist, report potential issues.",
    {
      projectDir: z.string().describe("Mod project directory"),
    },
    async ({ projectDir }) => {
      try {
        const issues: string[] = [];
        const info: string[] = [];

        // Check structure
        const requiredDirs = ["source/archive"];
        for (const dir of requiredDirs) {
          try {
            await stat(join(projectDir, dir));
            info.push(`OK: ${dir}/ exists`);
          } catch {
            issues.push(`MISSING: ${dir}/ directory`);
          }
        }

        // Count files
        try {
          const archiveFiles = await listFilesRecursive(join(projectDir, "source", "archive"));
          info.push(`Archive files: ${archiveFiles.length}`);

          // Check for common issues
          const jsonFiles = archiveFiles.filter((f) => f.endsWith(".json"));
          if (jsonFiles.length > 0) {
            issues.push(`WARNING: ${jsonFiles.length} .json files in archive/ — these should be converted back to game format before packing`);
          }

          const emptyExts = archiveFiles.filter((f) => !extname(f));
          if (emptyExts.length > 0) {
            issues.push(`WARNING: ${emptyExts.length} files without extension`);
          }
        } catch {
          issues.push("Cannot read source/archive directory");
        }

        // Check for packed output
        try {
          const packed = await listFilesRecursive(join(projectDir, "packed"));
          info.push(`Packed files: ${packed.length}`);
        } catch {
          info.push("No packed/ directory yet (run build_mod to create)");
        }

        const status = issues.length === 0 ? "VALID" : "HAS ISSUES";
        let output = `Project: ${projectDir}\nStatus: ${status}\n\n`;
        output += info.map((i) => `  ${i}`).join("\n");
        if (issues.length > 0) {
          output += `\n\nIssues (${issues.length}):\n${issues.map((i) => `  ${i}`).join("\n")}`;
        }

        return formatSuccess(output);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "strip_unused",
    "Analyze a mod project and identify files that are not referenced by any other file. Helps reduce mod size by finding orphaned assets.",
    {
      projectDir: z.string().describe("Mod project directory"),
    },
    async ({ projectDir }) => {
      try {
        const archiveDir = join(projectDir, "source", "archive");
        const files = await listFilesRecursive(archiveDir);

        if (files.length === 0) return formatSuccess("No files in project");

        // Collect all references
        const allRefs = new Set<string>();
        for (const file of files) {
          const fullPath = join(archiveDir, file);
          if (extname(file) === ".json") continue;

          try {
            await runWolvenKit(["convert", "serialize", "-p", fullPath], { timeout: 15_000 });
            const jsonContent = await readFile(fullPath + ".json", "utf-8");
            const parsed = JSON.parse(jsonContent);
            extractRefs(parsed, allRefs);
          } catch {
            // Skip files that can't be converted
          }
        }

        // Find unreferenced files
        const unreferenced = files.filter((f) => {
          const normalized = f.replace(/\\/g, "/");
          return !allRefs.has(normalized) && ![...allRefs].some((r) => r.includes(normalized));
        });

        if (unreferenced.length === 0) {
          return formatSuccess("All files appear to be referenced. No orphans found.");
        }

        return formatSuccess(
          `Potentially unused files (${unreferenced.length}/${files.length}):\n${unreferenced.map((f) => `  ${f}`).join("\n")}\n\nNote: Root entity/appearance files won't be referenced internally — verify before removing.`
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "get_cooked_size",
    "Estimate the final packed size of a mod project by measuring the source/archive directory.",
    {
      projectDir: z.string().describe("Mod project directory"),
    },
    async ({ projectDir }) => {
      try {
        const archiveDir = join(projectDir, "source", "archive");
        const files = await listFilesRecursive(archiveDir);
        let totalSize = 0;
        const byExt = new Map<string, { count: number; size: number }>();

        for (const file of files) {
          try {
            const s = await stat(join(archiveDir, file));
            totalSize += s.size;
            const ext = extname(file) || "(no ext)";
            const entry = byExt.get(ext) ?? { count: 0, size: 0 };
            entry.count++;
            entry.size += s.size;
            byExt.set(ext, entry);
          } catch {
            // Skip
          }
        }

        const sorted = [...byExt.entries()].sort((a, b) => b[1].size - a[1].size);
        let output = `Mod size estimate for ${projectDir}:\n`;
        output += `  Total: ${(totalSize / (1024 * 1024)).toFixed(1)} MB (${files.length} files)\n\n`;
        output += `By type:\n`;
        for (const [ext, { count, size }] of sorted) {
          output += `  ${ext}: ${count} files, ${(size / (1024 * 1024)).toFixed(2)} MB\n`;
        }
        output += `\nNote: Packed .archive will be similar size (already compressed game format).`;

        return formatSuccess(output);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "generate_tweakxml",
    "Generate a TweakXL YAML template for creating or modifying a TweakDB record. Provides a starting template you can customize.",
    {
      recordType: z
        .string()
        .describe("Record type (e.g., 'Item', 'Weapon', 'Vehicle', 'StatusEffect')"),
      basePath: z
        .string()
        .optional()
        .describe("Base TweakDB path to clone from (e.g., 'Items.Preset_Katana_Saburo')"),
    },
    async ({ recordType, basePath }) => {
      try {
        const templates: Record<string, string> = {
          Item: `# TweakXL - Custom Item
${basePath ? `$base: ${basePath}` : "# $base: Items.Preset_Katana_Saburo"}
Items.MyCustomItem:
  $type: gamedataItem_Record
  displayName: LocKey#MyItem_Name
  localizedDescription: LocKey#MyItem_Desc
  quality: Quality.Legendary
  # Add more properties...`,

          Weapon: `# TweakXL - Custom Weapon
${basePath ? `$base: ${basePath}` : "# $base: Items.Preset_Katana_Saburo"}
Items.MyCustomWeapon:
  $type: gamedataWeaponItem_Record
  displayName: LocKey#MyWeapon_Name
  localizedDescription: LocKey#MyWeapon_Desc
  quality: Quality.Legendary
  attacks:
    - Attacks.GenericMeleeAttack
  # Add more properties...`,

          Vehicle: `# TweakXL - Custom Vehicle
${basePath ? `$base: ${basePath}` : "# $base: Vehicle.v_sport2_quadra_type66"}
Vehicle.MyCustomVehicle:
  $type: gamedataVehicle_Record
  displayName: LocKey#MyVehicle_Name
  # Add more properties...`,

          StatusEffect: `# TweakXL - Custom Status Effect
${basePath ? `$base: ${basePath}` : "# $base: BaseStatusEffect.Berserk"}
BaseStatusEffect.MyCustomEffect:
  $type: gamedataStatusEffect_Record
  duration:
    $type: gamedataStatModifierGroup_Record
    statType: BaseStats.MaxDuration
    modifiers:
      - $type: gamedataConstantStatModifier_Record
        value: 10
  # Add more properties...`,
        };

        const template = templates[recordType] ?? `# TweakXL - Custom ${recordType}\n# No template available for type "${recordType}".\n# Available types: ${Object.keys(templates).join(", ")}`;

        return formatSuccess(template);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

function extractRefs(obj: unknown, refs: Set<string>, depth = 0): void {
  if (depth > 10 || !obj) return;
  if (typeof obj === "string" && obj.match(/\.\w{2,10}$/)) refs.add(obj);
  else if (Array.isArray(obj)) obj.forEach((i) => extractRefs(i, refs, depth + 1));
  else if (typeof obj === "object") Object.values(obj as Record<string, unknown>).forEach((v) => extractRefs(v, refs, depth + 1));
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
