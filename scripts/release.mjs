#!/usr/bin/env node
/**
 * Cuts a release: `pnpm release 0.1.0` (add `--push` to push the tag).
 *
 * Installs are git dependencies (`github:kty/tweakpane-plus#v0.1.0`) and a
 * consumer-side build is not viable (pnpm 10 blocks dependency build
 * scripts), so the tag must point at a commit that contains `dist/`.
 *
 * 1. Checks the tree is clean, then runs typecheck, tests and the build.
 * 2. Bumps `version` in package.json and commits that on the current branch.
 * 3. On a detached commit on top of it, force-adds `dist/` and tags it
 *    `v<version>`. The branch itself never carries `dist/`.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const [version, ...flags] = process.argv.slice(2);
if (!version || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
  console.error("usage: pnpm release <x.y.z> [--push]");
  process.exit(1);
}
const push = flags.includes("--push");
const tag = `v${version}`;
const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { stdio: "inherit", ...opts });
const out = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();

if (out("git", ["status", "--porcelain"])) {
  console.error("release: the working tree is not clean");
  process.exit(1);
}
if (out("git", ["tag", "--list", tag])) {
  console.error(`release: ${tag} already exists`);
  process.exit(1);
}
const branch = out("git", ["rev-parse", "--abbrev-ref", "HEAD"]);

run("pnpm", ["typecheck"]);
run("pnpm", ["test"]);

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
if (pkg.version !== version) {
  pkg.version = version;
  writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
  run("git", ["commit", "-q", "-m", `chore: release ${tag}`, "package.json"]);
}
run("pnpm", ["build"]);

run("git", ["checkout", "-q", "--detach"]);
try {
  run("git", ["add", "-f", "dist"]);
  run("git", ["commit", "-q", "-m", `build: dist for ${tag}`]);
  run("git", ["tag", "-a", tag, "-m", tag]);
} finally {
  run("git", ["checkout", "-q", branch]);
}

console.log(`\nTagged ${tag} (with dist/) on top of ${branch}.`);
if (push) {
  run("git", ["push", "origin", branch, tag]);
} else {
  console.log(`Push with: git push origin ${branch} ${tag}`);
}
console.log(`Install with: pnpm add github:kty/tweakpane-plus#${tag}`);
