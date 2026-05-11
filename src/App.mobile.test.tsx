import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const css = fs.readFileSync(path.resolve(process.cwd(), 'src', 'App.css'), 'utf8')

describe('mobile friendly stylesheet', () => {
  it('includes responsive rules for narrow mobile screens and touch-friendly controls', () => {
    expect(css).toContain('@media (max-width: 640px)')
    expect(css).toContain('.input-row')
    expect(css).toContain('flex-direction: column')
    expect(css).toContain('min-height: 44px')
    expect(css).toContain('grid-template-columns: 52px 1fr')
    expect(css).toContain('overflow-wrap: anywhere')
    expect(css).toContain('max(32px, env(safe-area-inset-bottom))')
  })
})
