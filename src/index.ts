import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

console.error("[wolvenkit-mcp] Starting...");
console.error(`[wolvenkit-mcp] CLI: ${process.env.WOLVENKIT_CLI ?? "cp77tools"}`);
console.error(`[wolvenkit-mcp] Game: ${process.env.CP77_GAME_DIR ?? "(default)"}`);

const server = createServer();
const transport = new StdioServerTransport();
await server.connect(transport);

console.error("[wolvenkit-mcp] Server running on stdio");
