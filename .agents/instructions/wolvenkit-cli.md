# WolvenKit CLI

What the server relies on. Read this before adding or changing a call to the
CLI.

## Reference version

- WolvenKit.CLI `10.0.0-beta.1`, a .NET tool whose command is `cp77tools`,
  built for .NET 10. WolvenKit 9 and earlier only support the game up to
  patch 2.31; patch 2.5 needs WolvenKit 10.
- The versions the code was last tested with are written in the README.
  When they change, update this page in the same change.

## Rules

- Never write a command or an option from memory: check it against
  `cp77tools <command> --help` of the reference version, or the
  [command list](https://wiki.redmodding.org/wolvenkit/wolvenkit-cli/usage/command-list).
- Run the binary directly, with an argument list and no shell. Its name comes
  from `WOLVENKIT_CLI` (default `cp77tools`), the game directory from
  `CP2077_DIR`.
- The exit code decides success. Output on stdout is not a success signal.
- Paths are passed as positional arguments: `-p`/`--path` is deprecated.
- Depot paths (inside archives and in `DepotPath` values) use backslashes
  and are lowercase; filesystem paths use the platform separator. Convert at
  the boundary, in one place.

## Commands of the reference version

`archive` (`--list`, `--pattern`, `--regex`, `--diff`), `unbundle`
(`--outpath`, `--pattern`, `--regex`, `--hash`), `uncook`, `export`
(`--outpath`, `--gamepath`, `--uext`), `import` (`--outpath`, `--keep`),
`convert serialize`, `convert deserialize`, `pack` (`--outpath`, a
directory), `conflicts` (the game directory, `--structured`), `build`,
`hash`, `oodle`, `wwise`, `settings`.

## Platform notes

- Linux: the package ships `libkraken.so` (x86-64), so archive and CR2W
  commands are expected to run natively. It ships the texture converter
  (`texconv`, DirectXTex) for Windows only: treat texture export and import
  as unsupported on Linux until a test proves otherwise.
