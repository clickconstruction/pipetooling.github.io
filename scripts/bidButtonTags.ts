import type { PluginObj } from '@babel/core'
import type * as t from '@babel/types'

/**
 * Give Bids controls names at compile time. Reading a rendered title, aria label or
 * button caption at click time could put a customer, address or amount in analytics.
 * Use only literal source words, then the handler's name. An explicit data-bid-action
 * wins for controls rendered in a loop (e.g. the five board shortcuts).
 */
export function bidButtonTags({ types }: { types: typeof t }): PluginObj {
  const seen = new Map<string, number>()
  return {
    visitor: {
      Program() { seen.clear() },
      JSXElement(path, state) {
        const el = path.node.openingElement
        if (el.name.type !== 'JSXIdentifier') return
        const tag = el.name.name
        const attrs = el.attributes.filter((a): a is t.JSXAttribute => a.type === 'JSXAttribute')
        const attr = (key: string) => attrs.find(a => a.name.name === key)
        const literal = (key: string) => {
          const value = attr(key)?.value
          return value?.type === 'StringLiteral' ? value.value : ''
        }
        if (attr('data-bid-action') || attr('data-tabkey')) return
        if (!['button', 'a', 'summary'].includes(tag) &&
            !(tag === 'input' && ['checkbox', 'radio', 'submit', 'button'].includes(literal('type'))) &&
            literal('role') !== 'button') return

        const child = path.node.children.find((c): c is t.JSXText => c.type === 'JSXText' && /[a-z]/i.test(c.value))
        const handler = (attr('onClick') ?? attr('onChange'))?.value
        const expr = handler?.type === 'JSXExpressionContainer' ? handler.expression : null
        let name = expr?.type === 'Identifier' ? expr.name : ''
        if (expr) types.traverseFast(expr, node => {
          if (name || (!types.isCallExpression(node) && !types.isOptionalCallExpression(node))) return
          const fn = types.isMemberExpression(node.callee) ? node.callee.property : node.callee
          if (types.isIdentifier(fn) && !['stopPropagation', 'preventDefault'].includes(fn.name)) name = fn.name
        })
        const words = [child?.value, literal('aria-label'), literal('id'), literal('data-testid'), name, literal('title')]
          .find(s => s && /[a-z]/i.test(s)) ?? (literal('type') || tag) + '-line-' + el.loc?.start.line
        const slug = words.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 44).replace(/^-|-$/g, '')
        const file = state.filename?.split('/').pop()?.replace(/\.tsx$/, '') ?? 'Bids'
        const key = file + '/' + slug
        const number = (seen.get(key) ?? 0) + 1
        seen.set(key, number)
        el.attributes.push(types.jsxAttribute(types.jsxIdentifier('data-bid-action'), types.stringLiteral(number === 1 ? key : key + '-' + number)))
      },
    },
  }
}

export function bidsBabel(id: string) {
  return /\/src\/(pages\/Bids|components\/bids\/[\w/-]+)\.tsx$/.test(id)
    ? { plugins: [bidButtonTags] } : {}
}
