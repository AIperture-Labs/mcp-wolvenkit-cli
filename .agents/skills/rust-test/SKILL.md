---
name: rust-test
description: Run Rust tests with cargo. Use to verify a Rust change or after fixing a failing test.
---

# Rust test

Run `cargo test` from the project root. Tests of an exercise (see
[Learning Mode](../../../AGENTS.md#learning-mode)) are marked `#[ignore]`
until the maintainer has written the implementation; run them with
`cargo test -- --ignored`.
