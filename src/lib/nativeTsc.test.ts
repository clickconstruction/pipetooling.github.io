import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error — scripts/lib/runTsc.mjs runs the kernel on bare Node, so it is plain JS with no types
import * as kernel from '../../scripts/lib/nativeTsc.mjs'

/**
 * scripts/lib/nativeTsc.mjs says where TypeScript 7's native compiler is on a machine (v2.9911). These pin the
 * package and the path for the machines the repo runs on, the line when the compiler is not installed, that
 * package.json names every platform at one version, and that TypeScript 5.6 stays beside it for the scripts
 * and eslint.
 */
type Where = { platform: string; arch: string }
const k = kernel as {
  NATIVE_SCOPE: string
  nativePackage: (o: Where) => string
  nativeTscPath: (o: Where & { root: string }) => string
  missingWords: (o: Where & { who: string; listed: boolean }) => string
}

const repo = join(__dirname, '..', '..')
const read = (...parts: string[]) => readFileSync(join(repo, ...parts), 'utf8')
type Pkg = { scripts: Record<string, string>; devDependencies: Record<string, string>; optionalDependencies?: Record<string, string> }
const pkg = JSON.parse(read('package.json')) as Pkg

describe('nativeTsc: where the compiler is', () => {
  it('names the package for a dev Mac, a GitHub runner and a Windows machine', () => {
    expect(k.nativePackage({ platform: 'darwin', arch: 'arm64' })).toBe('@typescript/typescript-darwin-arm64')
    expect(k.nativePackage({ platform: 'linux', arch: 'x64' })).toBe('@typescript/typescript-linux-x64')
    expect(k.nativePackage({ platform: 'win32', arch: 'x64' })).toBe('@typescript/typescript-win32-x64')
  })

  it('finds the program under the root, tsc.exe on Windows, whatever slash the root ends with', () => {
    expect(k.nativeTscPath({ root: '/repo', platform: 'linux', arch: 'x64' })).toBe('/repo/node_modules/@typescript/typescript-linux-x64/lib/tsc')
    expect(k.nativeTscPath({ root: '/repo/', platform: 'darwin', arch: 'arm64' })).toBe('/repo/node_modules/@typescript/typescript-darwin-arm64/lib/tsc')
    expect(k.nativeTscPath({ root: 'C:\\repo\\', platform: 'win32', arch: 'arm64' })).toBe('C:\\repo/node_modules/@typescript/typescript-win32-arm64/lib/tsc.exe')
  })

  it('a compiler that is not installed is no verdict, and the line says which of the two mends it is', () => {
    const listed = k.missingWords({ who: 'typecheck', platform: 'linux', arch: 'x64', listed: true })
    expect(listed).toBe(
      "typecheck: NO VERDICT. tsc did not start: TypeScript 7's compiler for this machine (@typescript/typescript-linux-x64) is not installed. Run npm ci: an install with optional packages left out skips it.",
    )
    const unlisted = k.missingWords({ who: 'build', platform: 'freebsd', arch: 'x64', listed: false })
    expect(unlisted).toContain('build: NO VERDICT. tsc did not start')
    expect(unlisted).toContain('(@typescript/typescript-freebsd-x64)')
    expect(unlisted).toContain('add it under optionalDependencies at the version of the others')
    for (const words of [listed, unlisted]) expect(words.split('\n')).toHaveLength(1)
  })
})

describe('nativeTsc: what package.json installs', () => {
  const native = Object.entries(pkg.optionalDependencies ?? {}).filter(([name]) => name.startsWith(`${k.NATIVE_SCOPE}/typescript-`))

  it('names the compiler for a dev Mac and for a GitHub runner, and for this machine', () => {
    const names = native.map(([name]) => name)
    expect(names).toContain('@typescript/typescript-darwin-arm64')
    expect(names).toContain('@typescript/typescript-linux-x64')
    expect(names, 'this machine has no compiler to run: add its package under optionalDependencies').toContain(k.nativePackage({ platform: process.platform, arch: process.arch }))
  })

  it('every platform is at one exact version of TypeScript 7, so two machines never check with two compilers', () => {
    const versions = new Set(native.map(([, version]) => version))
    expect([...versions]).toHaveLength(1)
    expect([...versions][0]).toMatch(/^7\.\d+\.\d+$/)
    const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, { version?: string; optional?: boolean }> }
    for (const [name, version] of native) {
      const locked = lock.packages[`node_modules/${name}`]
      expect(locked?.version, `${name} in package-lock.json`).toBe(version)
      expect(locked?.optional, `${name} is optional, so npm skips it on another platform`).toBe(true)
    }
  })

  it('TypeScript 5.6 stays as `typescript`: the scripts read source through its JS API and typescript-eslint needs it', () => {
    expect(pkg.devDependencies.typescript).toMatch(/^~5\./)
    expect(read('scripts', 'tsc-build.mjs')).toContain("import ts from 'typescript'")
    // The 7 package under another name takes node_modules/.bin/tsc, and its launcher does not load on Node 20.0.
    for (const deps of [pkg.devDependencies, pkg.optionalDependencies ?? {}]) {
      for (const [name, version] of Object.entries(deps)) expect(version, name).not.toMatch(/^npm:typescript@/)
    }
  })

  it('the runner starts the compiler by its path, and nothing else names a tsc of its own for the check', () => {
    const runner = read('scripts', 'lib', 'runTsc.mjs')
    expect(runner).toContain('const exe = nativeTscPath({ root: ROOT, ...here })')
    expect(runner).toContain("spawn(exe, tscArgs, { stdio: ['inherit', 'inherit', 'pipe'] })")
    expect(runner).not.toContain('node_modules/typescript/bin/tsc')
    expect(pkg.scripts.typecheck).toBe('node scripts/typecheck-queued.mjs')
    expect(pkg.scripts.build).toMatch(/^node scripts\/tsc-build\.mjs && /)
    expect(pkg.scripts.analyze).toMatch(/^node scripts\/tsc-build\.mjs && /)
  })
})
