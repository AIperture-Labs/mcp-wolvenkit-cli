import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { checkCliAvailable, getCliCommand } from "../cli.js";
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
}
