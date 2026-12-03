# Repository layout

Where things live. Read this before creating a file or a directory; if
nothing fits, ask instead of adding a top-level directory.

The repository is being rebuilt in Rust. Until the rebuild reaches parity,
the original TypeScript server stays in place as a reference; it gets no new
feature.

| Path | Content |
| --- | --- |
| `src/` | The crate: `main.rs` (entry point), `config.rs` (settings from the environment), `cli.rs` (runs the WolvenKit CLI), `server.rs` (MCP server and tool registration), one file per further module |
| `src/tools/` | MCP tools, one module per group |
| `tests/` | Integration tests and the fake CLI they run |
| `docs/` | Documentation (Markdown): `tools.md` lists the tools and the WolvenKit CLI reference; no plans or roadmaps, those live in issues |
| `.github/` | GitHub configuration: `workflows/` (CI) |
| `.agents/` | AI agent instructions (`instructions/`) and skills (`skills/`) |
| `.worktrees/` | Git worktrees, ignored by git (see `repo-workflow.md`) |
| `target/` | Build outputs, ignored by git |
| `src/**/*.ts` | Legacy TypeScript server, removed at parity |

Root files: `Cargo.toml`, `Cargo.lock`, `rustfmt.toml`, `.env.example`,
`.editorconfig`, `.gitattributes`, `.gitignore`, `AGENTS.md`, `README.md`,
`LICENSE`. Legacy, removed at parity: `package.json`, `package-lock.json`,
`tsconfig.json`, `.mcp.json`.

`.claude/skills` is a symlink to `.agents/skills`, so Claude Code finds the
same skills.

## Rules

- Generated files and caches (`target/`, tool caches) never go in the tree:
  they are ignored by git.
- A dependency is declared in `Cargo.toml` and pinned by `Cargo.lock` (see
  the [rust-deps](../skills/rust-deps/SKILL.md) skill).
- A new directory or a new kind of file updates this page in the same
  change.
