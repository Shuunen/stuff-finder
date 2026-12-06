import { createTextField, type Form } from './forms.utils'
import { state } from './state.utils'

export const convexUrlRegex = /^https:\/\/[a-z0-9-]+\.convex\.cloud$/u

export const settingsForm = {
  errorMessage: 'Convex deployment URL is required', // this is the default error message when the form is empty
  fields: {
    convexUrl: createTextField({
      isRequired: true,
      label: 'Convex deployment URL',
      link: 'https://docs.convex.dev/production/hosting/',
      regex: convexUrlRegex,
      value: state.credentials.convexUrl,
    }),
    wrap: createTextField({
      // optional, so an empty key is valid from the start
      isValid: true,
      label: 'WrapAPI key (optional, enables barcode suggestions)',
      regex: /^\w*$/u,
      value: state.credentials.wrap,
    }),
  },
  isTouched: false,
  isValid: false,
} satisfies Form
