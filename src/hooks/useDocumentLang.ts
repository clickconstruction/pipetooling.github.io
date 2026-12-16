import { useEffect } from 'react'

/**
 * A public page that reads in a language of its own says so on the document (finding 829), so a screen reader speaks
 * Spanish words as Spanish. Leaving the page puts back what was there, since the next page reads in its own language.
 * Null leaves the document alone: a page with several faces passes it for the faces that keep no language.
 */
export function useDocumentLang(lang: 'en' | 'es' | null): void {
  useEffect(() => {
    if (lang == null) return
    const before = document.documentElement.lang
    document.documentElement.lang = lang
    return () => {
      document.documentElement.lang = before
    }
  }, [lang])
}
