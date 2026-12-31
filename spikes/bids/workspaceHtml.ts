/// <reference types="vite/client" />
import packed from './.cache/workspace.txt?raw'
let template: Promise<string> | undefined
function unpack() {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))
  return new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).text()
}
export function workspaceHtml() {
  return (template ??= unpack())
}
