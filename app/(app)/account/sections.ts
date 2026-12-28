export const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'display', label: 'Display and language' },
  { id: 'password', label: 'Password' },
  { id: 'sign-in', label: 'Sign-in options' },
  { id: 'two-factor', label: 'Two-factor sign-in' },
  { id: 'whats-new', label: 'What’s new' },
] as const

export type SectionId = (typeof SECTIONS)[number]['id']

/** The section named in the address; anything else is the profile. */
export const sectionOf = (value: unknown): SectionId => SECTIONS.find((s) => s.id === value)?.id ?? 'profile'
