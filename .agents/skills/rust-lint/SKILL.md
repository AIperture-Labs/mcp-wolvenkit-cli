---
name: rust-lint
description: Lint Rust code with clippy. Use before committing Rust changes or when configuring lints.
---

# Rust lint

Run `cargo clippy --all-targets -- -D warnings` from the project root. The
lints come from `[lints]` in `Cargo.toml`; don't pass lint flags or override
them.
