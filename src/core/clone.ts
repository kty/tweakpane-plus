/**
 * Deep clone and deep compare for param values.
 *
 * Params hold primitives, arrays and plain objects (colours and points are
 * plain objects that Tweakpane writes in place). Anything else — a class
 * instance, a function — is treated as an opaque value and passed by reference.
 */

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function deepClone<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => deepClone(v)) as T;
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value)) out[k] = deepClone(value[k]);
    return out as T;
  }
  return value;
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (isPlainObject(a)) {
    if (!isPlainObject(b)) return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(
      (k) =>
        Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]),
    );
  }
  return false;
}

/**
 * Whether a stored value can stand in for a code default: same primitive type,
 * same array-ness, and for objects every key of the default present with a
 * matching shape. Extra keys in the stored value are tolerated and dropped.
 */
export function sameShape(stored: unknown, fallback: unknown): boolean {
  if (Array.isArray(fallback)) return Array.isArray(stored);
  if (isPlainObject(fallback)) {
    if (!isPlainObject(stored)) return false;
    return Object.keys(fallback).every(
      (k) => k in stored && sameShape(stored[k], fallback[k]),
    );
  }
  if (fallback === null) return stored === null;
  return (
    typeof stored === typeof fallback &&
    !isPlainObject(stored) &&
    !Array.isArray(stored)
  );
}

/** Keeps only the keys the fallback has, recursively, so extra stored keys never leak in. */
export function fitShape<T>(stored: unknown, fallback: T): T {
  if (isPlainObject(fallback) && isPlainObject(stored)) {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(fallback))
      out[k] = fitShape(stored[k], fallback[k]);
    return out as T;
  }
  return deepClone(stored) as T;
}
