---
name: wolvenkit-cli
description: Check a WolvenKit CLI (cp77tools) command or option against the reference version, or review the changes of a new WolvenKit release. Use before adding or changing a call to the CLI.
---

# WolvenKit CLI

The server is a bridge to `cp77tools`. The reference version, the game patch
it was tested with and the command behind each MCP tool are in the "WolvenKit
CLI reference" section of `docs/tools.md`. Never write a command or an option
from memory.

## Read a command

With the CLI installed, the reference is its own help:

```sh
cp77tools --help
cp77tools <command> --help
```

Without it, read the source: every command is a class
`WolvenKit.CLI/Commands/<Name>Command.cs`, and its options are declared in
the constructor. At the tag of the reference version:

```sh
cd "$(mktemp -d)" && git init -q
git fetch -q --depth=1 --filter=blob:none https://github.com/WolvenKit/WolvenKit.git tag <tag>
git show <tag>:WolvenKit.CLI/Commands/UnbundleCommand.cs
```

WolvenKit is under GPL-3.0 and this project under MIT: read its code to
learn what a command does, never copy it.

## Review a new release

```sh
git fetch -q --depth=1 --filter=blob:none https://github.com/WolvenKit/WolvenKit.git tag <old> tag <new>
git diff --stat <old> <new> -- WolvenKit.CLI/
git diff <old> <new> -- WolvenKit.CLI/Commands/
```

A change that affects a tool gets its own `fix(tools)` or `feat(tools)`
change, with a test, and updates `docs/tools.md`.

## Rules for a call

- The binary runs directly, with an argument list and no shell. Its name
  comes from `WOLVENKIT_CLI` (default `cp77tools`), the game directory from
  `CP2077_DIR`.
- The exit code decides success; output on stdout is not a success signal.
- Paths are positional arguments: `-p`/`--path` is deprecated.
- Depot paths (inside archives and in `DepotPath` values) use backslashes
  and are lowercase; filesystem paths use the platform separator. Convert in
  one place.
- Linux: the CLI ships `libkraken.so`, so archive and CR2W commands are
  expected to run natively. It ships the texture converter (`texconv`,
  DirectXTex) for Windows only: treat texture export and import as
  unsupported on Linux until a test proves otherwise.
