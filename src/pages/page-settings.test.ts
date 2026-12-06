import { invariant } from 'es-toolkit'
import { safeParse } from 'valibot'
import { settingsSchemas } from './page-settings.schemas'

describe('Page Settings', () => {
  const [settingsSchema] = settingsSchemas
  invariant(settingsSchema, 'settingsSchema is required for tests')

  it('settingsSchemas A should validate valid data', () => {
    const result = safeParse(settingsSchema, {
      convexUrl: 'https://happy-animal-123.convex.cloud',
      wrap: '',
    })
    expect(result.success).toBe(true)
  })

  it('settingsSchemas B should invalidate invalid data', () => {
    const result = safeParse(settingsSchema, {
      convexUrl: 'https://happy-animal-123.convex.site/',
    })
    expect(result.success).toBe(false)
    invariant(!result.success, 'result should not be successful')
    expect(result.issues.map(issue => issue.message)).toMatchInlineSnapshot(`
      [
        "Use your deployment URL, like https://happy-animal-123.convex.cloud",
        "Invalid key: Expected "wrap" but received undefined",
      ]
    `)
  })
})
