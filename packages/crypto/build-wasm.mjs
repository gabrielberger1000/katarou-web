// Keep local checkout and Cargo cache paths out of the distributed binary.
// CARGO_ENCODED_RUSTFLAGS takes precedence over .cargo/config.toml, so
// include the getrandom backend explicitly. Paths can contain spaces.
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rust = fileURLToPath(new URL("./rust/", import.meta.url));
const cargo = resolve(process.env.CARGO_HOME || join(homedir(), ".cargo"));
const flags = [
  "--cfg", 'getrandom_backend="wasm_js"',
  "--remap-path-prefix=" + cargo + "=/cargo",
  "--remap-path-prefix=" + resolve(rust) + "=/katarou/crypto",
];
execFileSync("wasm-pack", [
  "build", "--target", "web", "--release", "--out-dir", "../pkg",
  "--out-name", "katarou_crypto", "--", "--locked",
], {
  cwd: rust, stdio: "inherit",
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join("\x1f") },
});
