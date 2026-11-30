/**
 * The edge kernels the lowest project reads, as a `files` list in `scripts/lowest-kernels.json` that
 * `tsconfig.lowest.json` takes through `extends` (punch list #434, the split's step 4a). Plain JS:
 * scripts/gen-lowest-project.mjs, scripts/typecheck-queued.mjs and scripts/tsc-build.mjs run it on bare Node,
 * and src/lib/lowestKernels.test.ts pins it on a small tree of its own.
 *
 * Why a list. The lowest project is `src/lib`, `src/utils`, `src/types` and `src/constants` without their
 * tests, and it emits declarations, so it is `composite`. A composite project refuses a file it imports that
 * its own config does not name (TS6307). The lowest folders import about 340 of the files under
 * `supabase/functions`, and the folder as a whole cannot be named: most of it runs on Deno alone. So the list
 * is what the folders import, followed all the way down, as TypeScript itself resolves it.
 *
 * Why a file of its own. A root `tsconfig*.json` is in the key of CI's typecheck cache, and a change to one
 * brings the whole suite back to a pull request's own run (scripts/lib/nearTests.mjs). A kernel joins the list
 * a few times a week, and neither is wanted for that: tsc takes one root file more from a restored build info
 * as it takes a new file under `src`. So the config holds the options and is hashed, and the list is not.
 * A path in an extended config is read from that config's own folder, hence the `../` on every line.
 *
 * Why the type check writes it. Two pull requests that each import a kernel for the first time would each
 * need the other's line, so whichever merged second would go red on a list it never touched. So
 * `npm run typecheck` and the build's `tsc -b` write the list before tsc reads it, and a list one kernel
 * behind never fails a run. The committed copy is what a plain `tsc -p` reads, and CI warns when it is behind.
 *
 * Why the project above is read too (step 6a). The middle project, the components, hooks and contexts, is
 * composite as well and imports kernels of its own, five of them on 2026-11-29 that no lowest folder reads.
 * They are written into this one list, so the lowest project holds every kernel and the middle one reads a
 * kernel as it reads any lowest file, by its declaration.
 *
 * It reads one file at a time and checks no types: about four seconds, in a few hundred MB. Until 2026-11-29 it
 * built one TypeScript program over both projects' files, which held every file's tree at once: about 1.9 GB
 * on a pull request's own run and past Node's default 2 GB heap on the merge queue's build of the same pull
 * request, where it took the type check down with it (an abort, which no `catch` sees).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import ts from 'typescript'

export const LOWEST_CONFIG = 'tsconfig.lowest.json'
/**
 * The composite projects above the lowest one (the split's step 6a). Their folders import edge kernels too, some
 * of them kernels no lowest folder reads, and a composite project refuses those the same way. They join the one
 * list: a kernel is the lowest project's file whoever reads it, and a project above reads its declaration.
 */
export const READER_CONFIGS = ['tsconfig.middle.json', 'tsconfig.areas.json']
export const KERNEL_LIST = 'scripts/lowest-kernels.json'
const KERNELS = 'supabase/functions/'

const posix = (path) => path.split('\\').join('/')

/**
 * The list as it stands and as it should be, under `root`. Throws an Error whose message says what is wrong
 * when the config does not take its files from the list, or when TypeScript cannot read the config.
 * `added` and `gone` are repo-relative paths; `behind` is true when the file is not what `next` holds.
 */
export function readLowestKernels(root) {
  const configPath = resolve(root, LOWEST_CONFIG)
  const listPath = resolve(root, KERNEL_LIST)
  const listDir = dirname(listPath)

  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const extended = [config.extends].flat()
  if (!extended.includes(`./${KERNEL_LIST}`) || config.files !== undefined) {
    throw new Error(`${LOWEST_CONFIG} must take its files from ./${KERNEL_LIST} through "extends" and name none itself.`)
  }

  let text = ''
  try {
    text = readFileSync(listPath, 'utf8')
  } catch {
    // No list yet: everything the folders import is to add.
  }
  let listedRaw = []
  try {
    listedRaw = text ? (JSON.parse(text).files ?? []) : []
  } catch {
    // A list that is not JSON (a conflict's markers left in it) is written again whole.
  }
  const listed = listedRaw.map((f) => posix(relative(root, resolve(listDir, f))))

  // The folders' own files are the roots; the list is left out so a kernel nobody imports any more falls off.
  const withoutList = { ...config, extends: extended.filter((e) => e !== `./${KERNEL_LIST}`) }
  const parsed = ts.parseJsonConfigFileContent(withoutList, ts.sys, root, undefined, configPath)
  if (parsed.errors.length) {
    throw new Error(parsed.errors.map((e) => ts.flattenDiagnosticMessageText(e.messageText, '\n')).join('\n'))
  }
  // And the files of each project above, where there is one: what they import of the kernels is listed too.
  const rootNames = [...parsed.fileNames]
  for (const reader of READER_CONFIGS) {
    const readerPath = resolve(root, reader)
    if (!existsSync(readerPath)) continue
    const raw = ts.readConfigFile(readerPath, ts.sys.readFile)
    const above = raw.error ? { errors: [raw.error], fileNames: [] } : ts.parseJsonConfigFileContent({ ...raw.config, references: undefined }, ts.sys, root, undefined, readerPath)
    if (above.errors.length) {
      throw new Error(`${reader}: ${above.errors.map((e) => ts.flattenDiagnosticMessageText(e.messageText, '\n')).join('\n')}`)
    }
    rootNames.push(...above.fileNames)
  }
  const files = filesReadFrom(rootNames, parsed.options, root)
    .map((f) => posix(relative(root, f)))
    .filter((f) => f.startsWith(KERNELS))
    .sort()

  const next = `${JSON.stringify({ files: files.map((f) => posix(relative(listDir, resolve(root, f)))) }, null, 2)}\n`
  const was = new Set(listed)
  const now = new Set(files)
  return {
    files,
    next,
    behind: next !== text,
    added: files.filter((f) => !was.has(f)),
    gone: listed.filter((f) => !now.has(f)),
  }
}

/** A file TypeScript parses for its imports; a `.json` a file imports is named and not opened. */
const PARSED = /\.(?:[cm]?tsx?|[cm]?jsx?)$/
const SAYS_IMPORT = /\bimport\b\s*\(/

/**
 * Every file the roots read, the roots included, followed all the way down: what `ts.createProgram` would hold
 * but for the libraries, which it reads and nothing here follows. One file is parsed, its imports are resolved
 * as tsc resolves them (`ts.resolveModuleName`, the config's own options, `paths` included), and its tree is
 * let go before the next is read, so the most held is one file's tree and the set of names.
 *
 * What counts as an import is what the compiler's own program counts: an `import` or `export … from` at the
 * top of a file, an `import x = require('…')`, a `declare module '…'` that adds to a module, an `import('…')`
 * call or an `import('…')` type anywhere in the file, and a `/// <reference path>`. A name that resolves into
 * a package is not followed: no package reads a kernel.
 */
export function filesReadFrom(rootNames, options, root) {
  const host = ts.sys
  const cache = ts.createModuleResolutionCache(root, (f) => (host.useCaseSensitiveFileNames ? f : f.toLowerCase()), options)
  const seen = new Set()
  const queue = []
  const take = (file) => {
    if (seen.has(file)) return
    seen.add(file)
    queue.push(file)
  }
  for (const file of rootNames) take(file)

  while (queue.length) {
    const file = queue.pop()
    if (!PARSED.test(file)) continue
    const text = host.readFile(file)
    if (text === undefined) continue
    const source = ts.createSourceFile(file, text, options.target ?? ts.ScriptTarget.ESNext, false)
    const names = []
    const fromStatements = (statements, nested) => {
      for (const node of statements) {
        if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
          names.push(node.moduleSpecifier.text)
        } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteralLike(node.moduleReference.expression)) {
          names.push(node.moduleReference.expression.text)
        } else if (ts.isModuleDeclaration(node) && ts.isStringLiteral(node.name)) {
          // In a module, `declare module './x'` adds to that file and tsc reads it. In a script it declares a
          // module of that name, and only what its body imports is read.
          if (!nested && ts.isExternalModule(source)) names.push(node.name.text)
          else if (!nested && node.body && ts.isModuleBlock(node.body)) fromStatements(node.body.statements, true)
        }
      }
    }
    fromStatements(source.statements, false)
    if (SAYS_IMPORT.test(text)) {
      const visit = (node) => {
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length >= 1 && ts.isStringLiteralLike(node.arguments[0])) {
          names.push(node.arguments[0].text)
        } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
          names.push(node.argument.literal.text)
        }
        ts.forEachChild(node, visit)
      }
      visit(source)
    }
    for (const name of names) {
      const found = ts.resolveModuleName(name, file, options, host, cache).resolvedModule
      if (found && !found.isExternalLibraryImport) take(found.resolvedFileName)
    }
    for (const ref of source.referencedFiles) {
      const path = resolve(dirname(file), ref.fileName)
      if (host.fileExists(path)) take(path)
    }
  }
  return [...seen]
}

/** The same, and the file written again when it is behind. */
export function writeLowestKernels(root) {
  const result = readLowestKernels(root)
  if (result.behind) writeFileSync(resolve(root, KERNEL_LIST), result.next)
  return result
}

/**
 * The line a run prints when it wrote the list again, or null when the list was current. `who` names the
 * caller, `typecheck` or `build`.
 */
export function kernelListWords({ who, behind, added, gone }) {
  if (!behind) return null
  const lead = `${who}: ${KERNEL_LIST} was behind what the lowest project’s folders and the middle project’s import, so it is written again before tsc reads it`
  if (!added && !gone) return `${lead}: the same kernels, written as the script writes them. Commit it with your change.`
  const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`
  return `${lead}: ${counted(added, 'kernel', 'kernels')} added, ${counted(gone, 'kernel', 'kernels')} taken off. Commit it with your change.`
}

/**
 * Writes the list when it is behind and says so in one line through `log`. A list that cannot be read or
 * written is said in one line too and never throws: tsc then reads the list as it stands and says what is
 * wrong in its own words.
 */
export function keepKernelListCurrent({ root, who, log = console.error }) {
  try {
    const result = writeLowestKernels(root)
    const words = kernelListWords({ who, behind: result.behind, added: result.added.length, gone: result.gone.length })
    if (words) log(words)
    return result
  } catch (e) {
    log(`${who}: the lowest project's list of edge kernels could not be written, so tsc reads ${KERNEL_LIST} as it stands: ${e && e.message ? e.message : String(e)}`)
    return null
  }
}
