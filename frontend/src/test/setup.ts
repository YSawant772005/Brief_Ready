import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// jsdom has neither of these.
Element.prototype.scrollIntoView = () => {}
globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS
