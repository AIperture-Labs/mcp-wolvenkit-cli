# WolvenKit MCP — Cyberpunk 2077 Modding Tools

MCP server that gives Claude Code access to [WolvenKit](https://github.com/WolvenKit/WolvenKit) for Cyberpunk 2077 modding. Extract archives, convert game files to JSON, export/import textures and meshes, and build mods — all from your terminal.

Works offline (no game running needed). Pairs with [CET MCP](https://github.com/Y4rd13/cyber-engine-tweak-mcp) for a complete AI-assisted modding pipeline.

## How it works

```
Claude Code → stdio/JSON-RPC → MCP Server → WolvenKit CLI (cp77tools) → filesystem
```

## Requirements

- **Node.js** >= 18
- **[WolvenKit CLI](https://www.nuget.org/packages/WolvenKit.CLI)** (installed via dotnet):
  ```bash
  dotnet tool install -g WolvenKit.CLI
  ```
- **Cyberpunk 2077** (for game archives)

## Setup

```bash
# 1. Clone and build
git clone https://github.com/Y4rd13/wolvenkit-mcp.git
cd wolvenkit-mcp
npm install
npm run build

# 2. Claude Code picks up .mcp.json automatically
# Edit .mcp.json if your game path differs
```

## Tools (15)

### Archive Operations
| Tool | Description |
|------|-------------|
| `unbundle_archive` | Extract files from .archive (with wildcard filter) |
| `pack_archive` | Pack folder into .archive |
| `archive_info` | List all files inside an archive |
| `list_archives` | List all game archives |

### File Conversion
| Tool | Description |
|------|-------------|
| `convert_to_json` | REDengine file → editable JSON |
| `convert_from_json` | JSON → REDengine file |
| `inspect_file` | Quick structural summary of a game file |

### Asset Export/Import
| Tool | Description |
|------|-------------|
| `export_file` | Export to raw format (mesh→GLB, texture→PNG) |
| `import_file` | Import raw file back to REDengine format |
| `uncook_archive` | Extract + export in one step |

### Mod Projects
| Tool | Description |
|------|-------------|
| `create_mod_project` | Scaffold a mod project structure |
| `build_mod` | Pack and optionally install mod to game |
| `list_project_files` | List files in a mod project |

### Info
| Tool | Description |
|------|-------------|
| `wolvenkit_status` | CLI version, paths, availability check |
| `hash_value` | Compute FNV1a64 hash for game paths |

## Configuration

`.mcp.json` in the project root:

```json
{
  "mcpServers": {
    "wolvenkit": {
      "command": "node",
      "args": ["build/index.js"],
      "env": {
        "WOLVENKIT_CLI": "cp77tools",
        "CP77_GAME_DIR": "/path/to/Cyberpunk 2077",
        "CP77_MOD_DIR": "/path/to/Cyberpunk 2077/archive/pc/mod"
      }
    }
  }
}
```

## WSL2 Notes

The MCP server runs on WSL2 but calls the Windows WolvenKit CLI via `cmd.exe`. Paths are automatically converted between WSL (`/mnt/g/...`) and Windows (`G:\...`) formats.

## License

MIT
