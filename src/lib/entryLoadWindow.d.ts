/**
 * The mark on `window` that says the app's own code has run (finding 767; `entryLoadGuard.ts` sets it and the
 * script in `index.html` reads it).
 *
 * It is declared here, in a declaration file, and not inside `entryLoadGuard.ts`: a `declare global` inside a
 * module reaches only the parts of the type check that happen to import that module, and every declaration file
 * under `src` is a root file of every part (`lensWindow.d.ts` says the same of the lens).
 */
export {}

declare global {
  interface Window {
    /** True once the app's own code has run. From then on a lost file is the app's to mend, not `index.html`'s. */
    __entryLoaded?: boolean
  }
}
