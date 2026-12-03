# Repository layout

Where things live. Read this before creating a file or a directory; if
nothing fits, ask instead of adding a top-level directory.

The repository is being rebuilt in Python. Until the rebuild reaches parity,
the original TypeScript server stays in place as a reference; it gets no new
feature.

| Path                          | Content                                                              |
| ----------------------------- | -------------------------------------------------------------------- |
| `src/mcp_wolvenkit_cli/`      | The Python package: the MCP server and its modules                   |
| `src/mcp_wolvenkit_cli/tools/` | The MCP tools, one file per group                                   |
| `tests/`                      | pytest tests, `test_<module>.py`                                     |
| `.agents/instructions/`       | Rules for AI agents                                                  |
| `.agents/instructions/coding/` | Coding rules, one file per language                                 |
| `.agents/skills/<name>/`      | Procedures for AI agents (`SKILL.md`); `.claude/skills` links to it  |
| `.github/workflows/`          | CI                                                                   |
| `src/*.ts`, `src/tools/*.ts`, `src/utils/*.ts` | Legacy TypeScript server, removed at parity         |
| `.venv/`, `build/`, `dist/`   | Environments and build outputs, ignored by git                       |

Root files: `pyproject.toml`, `uv.lock`, `.editorconfig`, `.gitattributes`,
`.gitignore`, `.env.example`, `AGENTS.md`, `LICENSE`, `README.md`. Legacy,
removed at parity: `package.json`, `package-lock.json`, `tsconfig.json`,
`.mcp.json`.

## Rules

- Build outputs, caches and generated files never go in the tree.
- Nothing extracted from the game is committed: no `.archive`, no REDengine
  file, no JSON converted from one. A test uses a fake CLI or a file it
  builds itself.
- A dependency is declared in `pyproject.toml` and pinned by `uv.lock`.
- A new directory or a new kind of file updates this page in the same
  change.
