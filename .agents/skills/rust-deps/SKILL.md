---
name: rust-deps
description: Add or update Rust dependencies with cargo. Use when adding a crate or touching Cargo.lock.
---

# Rust dependencies

- `cargo add <crate>` adds a dependency; `cargo add --dev <crate>` adds a
  test-only one. Enable only the features the code uses.
- `cargo update -p <crate>` updates one dependency; never run a bare
  `cargo update` inside an unrelated change.
- Commit `Cargo.lock` with every dependency change.
