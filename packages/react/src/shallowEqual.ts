/**
 * Compares two values one level deep: equal if they are the same value, or
 * objects (or arrays) with the same keys whose values are `Object.is` equal.
 *
 * @param first - A value.
 * @param second - Another value.
 * @returns Whether the values are shallowly equal.
 */
export function shallowEqual(first: unknown, second: unknown): boolean {
  if (Object.is(first, second)) return true
  if (
    typeof first !== 'object' ||
    first === null ||
    typeof second !== 'object' ||
    second === null ||
    Array.isArray(first) !== Array.isArray(second)
  ) {
    return false
  }
  const firstKeys = Object.keys(first)
  if (firstKeys.length !== Object.keys(second).length) return false
  return firstKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(second, key) &&
      Object.is(Reflect.get(first, key), Reflect.get(second, key))
  )
}
