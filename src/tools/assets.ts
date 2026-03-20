import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWolvenKit } from "../cli.js";
import { formatError, formatCliResult } from "../utils/result.js";

export function registerAssetTools(server: McpServer): void {
  server.tool(
    "export_file",
    "Export a REDengine file to a raw format (meshes to GLB, textures to PNG/TGA/DDS, etc.). Supports .mesh, .xbm, .mlmask, .wem, and other formats.",
    {
      filePath: z.string().describe("Path to the REDengine file to export"),
      outputDir: z
        .string()
        .optional()
        .describe("Output directory (defaults to same directory as input)"),
      format: z
        .string()
        .optional()
        .describe("Export format for textures: png, tga, dds (default: png)"),
    },
    async ({ filePath, outputDir, format }) => {
      try {
        const args = ["export", "-p", filePath];
        if (outputDir) args.push("-o", outputDir);
        if (format) args.push("--uext", format);

        const result = await runWolvenKit(args, { timeout: 60_000 });
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "import_file",
    "Import a raw file back into REDengine format (PNG/TGA → XBM, GLB → mesh, etc.). The file must follow WolvenKit naming conventions.",
    {
      filePath: z
        .string()
        .describe("Path to the raw file to import (e.g., .png, .glb)"),
      outputDir: z
        .string()
        .optional()
        .describe("Output directory for the REDengine file"),
    },
    async ({ filePath, outputDir }) => {
      try {
        const args = ["import", "-p", filePath];
        if (outputDir) args.push("-o", outputDir);

        const result = await runWolvenKit(args, { timeout: 60_000 });
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  server.tool(
    "uncook_archive",
    "Extract and export all assets from an archive in one step — unbundles and converts to raw formats (textures to PNG, meshes to GLB, etc.). Use wildcard filter to limit scope.",
    {
      archive: z
        .string()
        .describe("Archive name or full path"),
      outputDir: z.string().describe("Output directory"),
      wildcard: z
        .string()
        .optional()
        .describe("Wildcard filter (e.g., '*.xbm' for textures only)"),
      format: z
        .string()
        .optional()
        .describe("Texture export format: png, tga, dds (default: png)"),
    },
    async ({ archive, outputDir, wildcard, format }) => {
      try {
        const args = ["uncook", "-p", archive, "-o", outputDir];
        if (wildcard) args.push("-w", wildcard);
        if (format) args.push("--uext", format);

        const result = await runWolvenKit(args, { timeout: 300_000 }); // 5min for large archives
        return formatCliResult(result);
      } catch (e) {
        return formatError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}
