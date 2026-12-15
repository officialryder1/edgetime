// Athlete registration: what the database's refusals mean to the athlete. Which events fit is
// `eligibility()` in lib/athletes.ts; the database (private.entry_problem) has the final say.

const REFUSALS: Record<string, string> = {
  registration_closed: 'Registration for this competition has closed.',
  competition_not_open: 'This competition is not taking registrations.',
  profile_required: 'Fill in your details first.',
  wrong_sex_for_event: 'One of the events does not fit. Reload the page and choose again.',
  outside_age_group: 'One of the events is outside the age group. Reload the page and choose again.',
  relays_need_teams: 'Relays are entered by teams, not here.',
  choose_events: 'Choose at least one event.',
  athlete_not_yours: 'That athlete is not on your list.',
}

export function refusalMessage(code: string | undefined): string {
  return (code && REFUSALS[code]) || 'Your request could not be sent. Try again.'
}
