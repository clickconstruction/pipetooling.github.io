// Standalone browser spike. Do not load Vite project settings or environment files.
const fs = require('node:fs'),
  p = require('node:path')
const root = p.resolve(process.argv[2] || p.join(__dirname, '../..'))
const output = p.resolve(process.argv[3] || p.join(root, '.cache/astra-gui'))
const esbuild = require(p.join(root, 'node_modules/esbuild'))
const fromSrc = (s) => p.join(root, 'src', s)
const plugin = {
  name: 'isolated-app',
  setup(build) {
    build.onResolve({ filter: /^\.\.\/\.\.\/src\// }, (a) =>
      a.resolveDir === __dirname
        ? build.resolve(fromSrc(a.path.slice(10)), { resolveDir: root, kind: a.kind })
        : undefined,
    )
    build.onResolve({ filter: /\/(supabase|useAuth)(\.tsx?)?$/ }, () => ({ path: p.join(__dirname, 'offline.ts') }))
    build.onResolve({ filter: /^(virtual:)|\?raw$/ }, (a) => ({ path: a.path, namespace: 'empty' }))
    build.onLoad({ filter: /.*/, namespace: 'empty' }, (a) => ({
      contents:
        a.path === 'virtual:pwa-register'
          ? 'export const registerSW=()=>()=>{}'
          : 'export default ' +
            (a.path.endsWith('?raw')
              ? '"Offline sample {{CONNECTOR_URL}}"'
              : a.path === 'virtual:punch-list'
                ? '{items:[]}'
                : a.path === 'virtual:app-version'
                  ? '"Astra spike"'
                  : '{}'),
    }))
    build.onResolve({ filter: /^@\// }, (a) =>
      build.resolve(fromSrc(a.path.slice(2)), { kind: a.kind, resolveDir: root }),
    )
  },
}
async function build() {
  const result = await esbuild.build({
    entryPoints: [p.join(__dirname, 'main.tsx')],
    absWorkingDir: root,
    nodePaths: [p.join(root, 'node_modules')],
    bundle: true,
    minify: true,
    write: false,
    metafile: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    jsx: 'automatic',
    outdir: output,
    plugins: [plugin],
    define: { 'import.meta.env': '{}', 'import.meta.glob': 'emptyRegistry', 'process.env.NODE_ENV': '"production"' },
    banner: { js: 'var emptyRegistry=()=>({});' + fs.readFileSync(p.join(__dirname, 'isolation.js'), 'utf8') + ';' },
    loader: { '.svg': 'dataurl', '.woff2': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.md': 'text' },
    logLevel: 'silent',
  })
  if (Object.keys(result.metafile.inputs).some((x) => /(^|\/)src\/(lib\/supabase|hooks\/useAuth)\.tsx?$/.test(x)))
    throw Error(
      'Live client included ' +
        Object.keys(result.metafile.inputs)
          .filter((x) => x.includes('supabase.ts') || x.includes('useAuth.ts'))
          .join(' '),
    )
  fs.mkdirSync(output, { recursive: true })
  const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script')
  const css = result.outputFiles.find((f) => f.path.endsWith('.css')).text
  fs.writeFileSync(
    p.join(output, 'ClickTooling Astra.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
 <title>ClickTooling · Astra spike</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`,
  )
  console.log(Object.keys(result.metafile.inputs).length, 'modules bundled. Live client excluded.')
}
build().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
