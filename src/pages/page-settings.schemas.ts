import { type InferOutput, object, pipe, regex, string } from 'valibot'
import { convexUrlRegex } from '../utils/settings.utils'

export const settingsSchema = object({
  convexUrl: pipe(string(), regex(convexUrlRegex, 'Use your deployment URL, like https://happy-animal-123.convex.cloud')),
  wrap: string(),
})

export const settingsSchemas = [settingsSchema]

export type SettingsFormData = InferOutput<typeof settingsSchema>
