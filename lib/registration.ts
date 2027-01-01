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
  event_closed: 'One of the events no longer takes entries. Reload the page and choose again.',
  event_full: 'One of the events is full. Reload the page and choose again.',
  mark_unreadable: 'One of the marks could not be read. Write times like 10.85 and distances like 7.45.',
  athlete_not_yours: 'That athlete is not on your list.',
  team_not_in_competition: 'That team is not in this competition. Reload the page and choose again.',
  wrong_sex_for_team: 'That team is for the other gender. Choose another team.',
  // Relay teams (register_relay_team)
  not_a_relay: 'That event is not a relay.',
  team_name_required: 'Give the team a name.',
  four_to_six_runners: 'Pick four athletes, and up to two reserves.',
  runner_twice: 'Each athlete can only be picked once.',
  runner_wrong_sex_for_event: 'One of the athletes does not fit this relay. Reload the page and choose again.',
  runner_outside_age_group: 'One of the athletes is outside the age group. Reload the page and choose again.',
  mixed_two_each: 'A mixed relay runs two women and two men on legs 1 to 4.',
  team_already_asked: 'You already asked to enter a team with that name.',
  already_in_another_team: 'One of the athletes is already in another of your teams in this relay.',
  runner_wrong_sex_for_team: 'A women’s team takes only women and a men’s team only men. Choose a mixed team, or no team.',
  not_editable: 'The organizer has already decided on that team, so it can no longer be changed.',
}

export function refusalMessage(code: string | undefined): string {
  return (code && REFUSALS[code]) || 'Your request could not be sent. Try again.'
}
