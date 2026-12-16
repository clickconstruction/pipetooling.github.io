/**
 * When Banking's row of sections must look again for its lit tab (finding 959). The row slides sideways on a phone
 * and the open tab, *Accounting*, sat fourth, past the edge: nothing on the first draw said which tab was open.
 * `useLitPillInView` moves the row when this key changes: the product, the lit tab of that product, and the role,
 * which lands after the first draw and adds a controller's tabs to the row.
 */
export function bankingSectionsLitKey(view: { product: string; mercuryTab: string | null | undefined; stripeTab: string | null | undefined; role: string | null | undefined }): string {
  const lit = view.product === 'mercury' ? view.mercuryTab : view.stripeTab
  return [view.product, lit ?? '', view.role ?? ''].join(':')
}
