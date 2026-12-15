# Katarou web client

Katarou helps people find language exchange partners. Discover lets you
search by either language, country or city. Matches explains the fit based
on reciprocal languages and your preferences. Saved keeps a private list
of people to revisit. After accepting an introduction, partners can chat
and suggest times through end-to-end encrypted messages.

This repository contains the
browser application, its shared TypeScript modules, the Rust wrapper around
Signal's libsignal and the compiled WebAssembly module.

## Build and test

Use Node.js 22 or newer and pnpm 9.15.0. Run the following from the root of
this repository. The included WebAssembly module lets you build the client
and run the client tests without Rust, a server or any credentials.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

Vite writes the static site to `apps/web/dist/`. The tests include two-party
encryption, session persistence, message delivery and verification of
reported messages using the bundled WebAssembly module.

## Run against a compatible service

The client expects a Katarou backend with Supabase Auth, signed directory
snapshots, database functions, Realtime and Edge Functions. This repository
does not provision those services. A build without configuration can be
tested but cannot connect to a service.

Before running `pnpm dev` or building for deployment, create
`apps/web/.env.local` with the service's **public** configuration.

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public browser key for that project |
| `VITE_SNAPSHOT_PUBKEY_HEX` | Ed25519 public key for verifying directory snapshots, in hex |
| `VITE_TURNSTILE_SITE_KEY` | Public Turnstile site key if the service uses it |

All browser build settings are visible to visitors. Keep private keys and
server credentials out of this file. For static hosting, serve the site
over HTTPS and direct page requests such as `/me` or `/messages/requests`
to `index.html`. Serve asset requests as files, including `application/wasm`
for WebAssembly. Upload the hashed assets before replacing the HTML. Keep
the previous release's assets available for open tabs that load a page later.

## Rebuild the encryption module

The [Rust manifest](packages/crypto/rust/Cargo.toml) selects
[libsignal v0.96.4](https://github.com/signalapp/libsignal/tree/v0.96.4).
[Cargo.lock](packages/crypto/rust/Cargo.lock) pins the exact revisions.
The wrapper in `packages/crypto/rust/src/lib.rs` adapts libsignal for use
from the browser. The build script remaps local paths in the binary.

The published module was built with Rust 1.96.1, wasm-pack 0.15.0 and
protoc 24.4. Install Git, rustup, wasm-pack and the Protocol Buffers
compiler, then run these commands with the dependencies above installed.

```sh
rustup target add wasm32-unknown-unknown
pnpm --filter @exchange/crypto build:wasm
pnpm test
pnpm build
```

The generated JavaScript, TypeScript declarations and WebAssembly go in
`packages/crypto/pkg/`. Changes to the Rust sources require a rebuild.

## License

Copyright © 2026 Katarou contributors. The web client is licensed under the
[GNU Affero General Public License, version 3 only](LICENSE) (AGPL-3.0-only).
It is distributed without warranty. The browser build includes
[libsignal](https://github.com/signalapp/libsignal/blob/v0.96.4/LICENSE)
under the same license. Third-party components retain their respective
copyrights and licenses.
