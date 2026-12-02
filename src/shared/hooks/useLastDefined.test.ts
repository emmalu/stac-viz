// @vitest-environment jsdom

import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useLastDefined } from './useLastDefined'

describe('useLastDefined', () => {
  it('keeps the last defined value while the input is undefined', () => {
    const { result, rerender } = renderHook(({ value, key }) => useLastDefined(value, key), {
      initialProps: { value: 'a' as string | undefined, key: 'ndvi' },
    })
    expect(result.current).toBe('a')
    rerender({ value: undefined, key: 'ndvi' })
    expect(result.current).toBe('a')
    rerender({ value: 'b', key: 'ndvi' })
    expect(result.current).toBe('b')
  })

  it('forgets the remembered value when the reset key changes', () => {
    const { result, rerender } = renderHook(({ value, key }) => useLastDefined(value, key), {
      initialProps: { value: 'ndvi scheme' as string | undefined, key: 'ndvi' },
    })
    rerender({ value: undefined, key: 'gaia' })
    expect(result.current).toBeUndefined()
    rerender({ value: 'gaia scheme', key: 'gaia' })
    expect(result.current).toBe('gaia scheme')
  })
})
