import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerArchiveTools } from "./tools/archive.js";
import { registerConvertTools } from "./tools/convert.js";
import { registerAssetTools } from "./tools/assets.js";
import { registerProjectTools } from "./tools/project.js";
import { registerInfoTools } from "./tools/info.js";
import { registerInspectTools } from "./tools/inspect.js";
import { registerModManagerTools } from "./tools/modmanager.js";

export function createServer(): McpServer {
  const server = new McpServer({
    name: "wolvenkit",
    version: "0.1.0",
  });

  registerArchiveTools(server);
  registerConvertTools(server);
  registerAssetTools(server);
  registerProjectTools(server);
  registerInfoTools(server);
  registerInspectTools(server);
  registerModManagerTools(server);

  return server;
}
