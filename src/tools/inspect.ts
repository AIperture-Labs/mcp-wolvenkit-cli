import { z } from "zod";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { getArchiveDir } from "../utils/paths.js";
import { formatSuccess, formatError } from "../utils/result.js";

async function convertAndParse(filePath: string): Promise<Record<string, unknown> | null> {
  await runWolvenKit(["convert", "serialize", "-p", filePath], { timeout: 30_000 });
  try {
    const content = await readFile(filePath + ".json", "utf-8");
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function extractReferences(obj: unknown, refs: Set<string>, depth = 0): void {
  if (depth > 15 || !obj) return;
  if (typeof obj === "string") {
    if (obj.match(/\.(mesh|ent|app|mi|mt|xbm|mlmask|csv|inkatlas|inkwidget|rig|anims|workspot|scene|quest|questphase|journal|community|w2mesh)$/i)) {
      refs.add(obj);
    }
  } else if (Array.isArray(obj)) {
    for (const item of obj) extractReferences(item, refs, depth + 1);
  } else if (typeof obj === "object") {
    for (const val of Object.values(obj as Record<string, unknown>)) {
      extractReferences(val, refs, depth + 1);
    }
  }
}

export function registerInspectTools(server: McpServer): void {
  server.tool(
    "get_file_dependencies",
    "List all files referenced by a REDengine file (materials, meshes, textures, etc). Converts to JSON and extracts all file path references. Essential for knowing what to extract when modifying a file.",
    {
      filePath: z.string().describe("Path to REDengine file to analyze"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert file");

        const refs = new Set<string>();
        extractReferences(parsed, refs);

        const sorted = [...refs].sort();
        return formatSuccess(
          `Dependencies for ${filePath} (${sorted.length}):\n${sorted.map((r) => `  ${r}`).join("\n")}`
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "extract_mesh_info",
    "Get mesh information without full export: submesh count, material references, bone count, vertex/index counts. Quick way to evaluate a mesh.",
    {
      filePath: z.string().describe("Path to .mesh file"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert mesh");

        const root = (parsed as any)?.Data?.RootChunk;
        if (!root) return formatError("Invalid mesh structure");

        const info: Record<string, unknown> = { file: filePath };

        if (root.renderResourceBlob?.renderChunkInfos) {
          info.submeshCount = root.renderResourceBlob.renderChunkInfos.length;
        }

        if (root.materialEntries) {
          info.materialCount = root.materialEntries.length;
          info.materials = root.materialEntries.map((m: any) => ({
            name: m.name,
            index: m.index,
          }));
        }

        if (root.externalMaterials) {
          info.externalMaterials = root.externalMaterials.map((m: any) =>
            m?.DepotPath?.["$value"] || m?.DepotPath || String(m)
          );
        }

        if (root.localMaterialBuffer?.materials) {
          info.localMaterialCount = root.localMaterialBuffer.materials.length;
        }

        if (root.boneNames) {
          info.boneCount = root.boneNames.length;
        }

        const refs = new Set<string>();
        extractReferences(root, refs);
        info.referencedFiles = [...refs].sort();

        return formatSuccess(JSON.stringify(info, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "get_texture_info",
    "Get texture (.xbm) information without exporting: resolution, format, mipmap count, compression type.",
    {
      filePath: z.string().describe("Path to .xbm file"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert texture");

        const root = (parsed as any)?.Data?.RootChunk;
        if (!root) return formatError("Invalid texture structure");

        const info: Record<string, unknown> = {
          file: filePath,
          width: root.setup?.width,
          height: root.setup?.height,
          depth: root.setup?.depth,
          format: root.setup?.rawFormat?.["$value"] || root.setup?.rawFormat,
          compression: root.setup?.compression?.["$value"] || root.setup?.compression,
          textureGroup: root.setup?.group?.["$value"] || root.setup?.group,
          isGamma: root.setup?.isGamma,
          mipCount: root.renderResourceBlob?.mipCount,
          sliceCount: root.renderResourceBlob?.sliceCount,
        };

        return formatSuccess(JSON.stringify(info, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "list_entity_components",
    "List all components of a .ent (entity) file: meshes, effects, animations, appearances, and their types.",
    {
      filePath: z.string().describe("Path to .ent file"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert entity");

        const root = (parsed as any)?.Data?.RootChunk;
        if (!root) return formatError("Invalid entity structure");

        const info: Record<string, unknown> = { file: filePath };

        if (root.components) {
          info.componentCount = root.components.length;
          info.components = root.components.map((c: any) => ({
            name: c.name,
            type: c["$type"],
          }));
        }

        if (root.appearances) {
          info.appearanceCount = root.appearances.length;
          info.appearances = root.appearances.map((a: any) => ({
            name: a.name,
            appearanceResource: a.appearanceResource?.DepotPath?.["$value"],
          }));
        }

        if (root.resolvedDependencies) {
          info.dependencyCount = root.resolvedDependencies.length;
        }

        return formatSuccess(JSON.stringify(info, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "find_appearances",
    "Search for .app (appearance) files related to an entity or keyword. Searches across all game archives.",
    {
      pattern: z.string().describe("Search pattern (e.g., 'johnny', 'player', 'katana')"),
      limit: z.number().optional().default(20).describe("Max results (default: 20)"),
    },
    async ({ pattern, limit }) => {
      try {
        const dir = getArchiveDir();
        const archives = (await readdir(dir)).filter((f) => f.endsWith(".archive")).sort();
        const lowerPattern = pattern.toLowerCase();
        const matches: string[] = [];

        for (const archive of archives) {
          if (matches.length >= limit) break;
          const result = await runWolvenKit(["archive", join(dir, archive)], { timeout: 30_000 });
          if (result.exitCode !== 0) continue;

          for (const line of result.stdout.split("\n")) {
            if (matches.length >= limit) break;
            const trimmed = line.trim();
            if (trimmed.endsWith(".app") && trimmed.toLowerCase().includes(lowerPattern)) {
              matches.push(`${archive}: ${trimmed}`);
            }
          }
        }

        return formatSuccess(
          matches.length > 0
            ? `Appearance files matching "${pattern}" (${matches.length}):\n${matches.map((m) => `  ${m}`).join("\n")}`
            : `No .app files matching "${pattern}" found`
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "find_materials",
    "Given a mesh file, list all materials it uses (.mi material instances and .mt material templates). Extracts from the mesh JSON.",
    {
      filePath: z.string().describe("Path to .mesh file"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert mesh");

        const root = (parsed as any)?.Data?.RootChunk;
        if (!root) return formatError("Invalid mesh structure");

        const materials: Array<{ name?: string; path?: string; type: string }> = [];

        if (root.externalMaterials) {
          for (const m of root.externalMaterials) {
            const path = m?.DepotPath?.["$value"] || String(m);
            materials.push({ path, type: "external" });
          }
        }

        if (root.preloadExternalMaterials) {
          for (const m of root.preloadExternalMaterials) {
            const path = m?.DepotPath?.["$value"] || String(m);
            materials.push({ path, type: "preload" });
          }
        }

        if (root.localMaterialBuffer?.materials) {
          for (const m of root.localMaterialBuffer.materials) {
            materials.push({
              name: m.name,
              path: m.baseMaterial?.DepotPath?.["$value"],
              type: "local",
            });
          }
        }

        if (root.materialEntries) {
          return formatSuccess(JSON.stringify({
            file: filePath,
            materialEntries: root.materialEntries.map((e: any) => ({
              name: e.name,
              index: e.index,
              isLocalInstance: e.isLocalInstance,
            })),
            materials,
          }, null, 2));
        }

        return formatSuccess(JSON.stringify({ file: filePath, materials }, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "list_inkatlas_slots",
    "List all texture slots in a .inkatlas file (UI texture atlases). Shows slot names and texture references.",
    {
      filePath: z.string().describe("Path to .inkatlas file"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert inkatlas");

        const root = (parsed as any)?.Data?.RootChunk;
        if (!root) return formatError("Invalid inkatlas structure");

        const info: Record<string, unknown> = { file: filePath };

        if (root.slots) {
          info.slotCount = root.slots.length;
          info.slots = root.slots.map((s: any) => ({
            texture: s.texture?.DepotPath?.["$value"],
            parts: s.parts?.map((p: any) => p.partName) || [],
          }));
        }

        return formatSuccess(JSON.stringify(info, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "get_animation_list",
    "List available animations in a .anims or .rig file. Shows animation names, durations, and bone counts.",
    {
      filePath: z.string().describe("Path to .anims or .rig file"),
    },
    async ({ filePath }) => {
      try {
        const parsed = await convertAndParse(filePath);
        if (!parsed) return formatError("Failed to convert file");

        const root = (parsed as any)?.Data?.RootChunk;
        if (!root) return formatError("Invalid animation structure");

        const info: Record<string, unknown> = { file: filePath };

        if (root.animations) {
          info.animationCount = root.animations.length;
          info.animations = root.animations.slice(0, 100).map((a: any) => ({
            name: a.name,
            duration: a.duration,
            type: a["$type"],
          }));
        }

        if (root.boneNames) {
          info.boneCount = root.boneNames.length;
          info.bones = root.boneNames.slice(0, 50);
        }

        return formatSuccess(JSON.stringify(info, null, 2));
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "search_game_files",
    "Search for game files by extension and name pattern within a specific archive. More targeted than search_archives — filters by file type.",
    {
      archive: z.string().describe("Archive name (e.g., 'basegame_4_gamedata.archive')"),
      extension: z.string().describe("File extension filter (e.g., 'ent', 'mesh', 'app', 'mi')"),
      pattern: z.string().optional().describe("Additional name pattern filter"),
      limit: z.number().optional().default(30).describe("Max results (default: 30)"),
    },
    async ({ archive, extension, pattern, limit }) => {
      try {
        const archivePath = archive.includes("/") || archive.includes("\\")
          ? archive
          : join(getArchiveDir(), archive);

        const result = await runWolvenKit(["archive", archivePath], { timeout: 30_000 });
        if (result.exitCode !== 0) return formatError(result.stderr || result.stdout);

        const ext = extension.startsWith(".") ? extension : `.${extension}`;
        const lowerPattern = pattern?.toLowerCase();
        const matches: string[] = [];

        for (const line of result.stdout.split("\n")) {
          if (matches.length >= limit) break;
          const trimmed = line.trim();
          if (!trimmed.endsWith(ext)) continue;
          if (lowerPattern && !trimmed.toLowerCase().includes(lowerPattern)) continue;
          matches.push(trimmed);
        }

        return formatSuccess(
          matches.length > 0
            ? `${ext} files in ${archive}${pattern ? ` matching "${pattern}"` : ""} (${matches.length}):\n${matches.map((m) => `  ${m}`).join("\n")}`
            : `No ${ext} files found${pattern ? ` matching "${pattern}"` : ""}`
        );
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}
