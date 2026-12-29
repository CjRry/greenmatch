import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'

// The default 1 s wait is too short when several test runs share the computer; a missing element still fails.
configure({ asyncUtilTimeout: 4000 })

afterEach(() => {
  cleanup()
  try {
    window.localStorage.clear()
  } catch {
    // happy-dom always has storage; real browsers may not.
  }
})
