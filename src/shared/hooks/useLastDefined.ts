import { useRef } from 'react'

/**
 * Remembers the last non-undefined value (so the map doesn't blank while you
 * type), forgetting it when `resetKey` changes.
 */
export function useLastDefined<T>(value: T | undefined, resetKey: string): T | undefined {
  const ref = useRef<{ key: string; value: T | undefined }>({ key: resetKey, value: undefined })
  if (ref.current.key !== resetKey) ref.current = { key: resetKey, value: undefined }
  if (value !== undefined) ref.current.value = value
  return ref.current.value
}
