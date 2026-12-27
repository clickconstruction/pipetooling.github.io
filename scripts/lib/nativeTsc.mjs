/**
 * Where TypeScript 7's compiler is on this machine, and what the runner says when it is not there.
 * Plain JS with no dependencies: scripts/lib/runTsc.mjs runs it on bare Node, and
 * src/lib/nativeTsc.test.ts pins it.
 *
 * TypeScript 7 checks types with a native program, one npm package for each platform
 * (`@typescript/typescript-<platform>-<arch>`, the program at `lib/tsc`). package.json names the platforms
 * this repo runs on under `optionalDependencies`, all at one version, and npm installs the one that fits the
 * machine. The runner starts that program by its path.
 *
 * Why not the `typescript` package at 7. Its launcher (`bin/tsc`) is a file with no extension in a package
 * of type `module`, which Node 20.0 refuses to load, and installed beside TypeScript 5.6 under another name
 * it takes `node_modules/.bin/tsc` from it (both read on 2026-12-26). TypeScript 5.6 stays as `typescript`:
 * the scripts that read source through the compiler's JS API and `typescript-eslint` need it, and 7 has no
 * such API at its main entry.
 */

/** The npm scope the platform packages live under. */
export const NATIVE_SCOPE = '@typescript'

/** The package that holds the compiler for a platform, as Node names the platform and its processor. */
export function nativePackage({ platform, arch }) {
  return `${NATIVE_SCOPE}/typescript-${platform}-${arch}`
}

/** The compiler's path under a repo root's node_modules, with `/` on every platform: Node takes it on Windows too. */
export function nativeTscPath({ root, platform, arch }) {
  const exe = platform === 'win32' ? 'tsc.exe' : 'tsc'
  return `${String(root).replace(/[\\/]+$/, '')}/node_modules/${nativePackage({ platform, arch })}/lib/${exe}`
}

/** The line when the compiler is not on the disk. `listed` says whether package.json names this platform's package. */
export function missingWords({ who, platform, arch, listed }) {
  const pkg = nativePackage({ platform, arch })
  const fix = listed
    ? 'Run npm ci: an install with optional packages left out skips it.'
    : `package.json does not name it: add it under optionalDependencies at the version of the others, then run npm install.`
  return `${who}: NO VERDICT. tsc did not start: TypeScript 7's compiler for this machine (${pkg}) is not installed. ${fix}`
}
