/** A value or the errors that stopped it. Returned instead of thrown at the contract's edge. */
export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly errors: E }
