# Rust coding rules

Applies to every Rust file in the repo.

- `Cargo.toml` is the single config file: one binary crate, edition 2024,
  `rust-version` set to the oldest toolchain CI builds with. `Cargo.lock` is
  committed.
- The layout is the one `cargo fmt` produces, with `max_width = 100` in
  `rustfmt.toml` and nothing else overridden.
- Lints are set in `[lints]` (`Cargo.toml`): clippy's default groups, with
  warnings denied in CI. A lint is silenced with
  `#[expect(..., reason = "...")]` on the item, never crate-wide.
- A fallible function returns `Result` and propagates with `?`. No `unwrap`
  or `expect` outside tests, except on an invariant the code just above
  proves, with the proof as the `expect` message.
- The errors of the crate are one `enum` deriving `thiserror::Error`; a
  message says what failed and on what (the command, the path).
- Borrow before cloning: a parameter is `&str`, `&Path` or `&[T]` unless the
  function keeps the value.
- One module per file, declared in `main.rs`; `mod.rs` only for `tools/`. An
  item is private unless another module uses it, then `pub(crate)`.
- Unit tests live in a `#[cfg(test)] mod tests` at the end of the file they
  test. A test that runs the server or the fake CLI lives in `tests/`.
- No `unsafe`.
- Doc comments are added on need, not by default: for an item whose use the
  name and the signature don't tell.
