// The terms athletes and coaches accept after onboarding. DEMO TEXT: the client will send the real terms; replacing
// them means a new TERMS_VERSION, and everyone is asked to accept again on their next visit.
export const TERMS_VERSION = 'demo-2026-12'

export const TERMS: { title: string; text: string }[] = [
  {
    title: 'Your account',
    text: 'Give your real name and date of birth. They decide which events and age groups you can enter. Keep your password to yourself; you are responsible for what is done with your account.',
  },
  {
    title: 'Entering competitions',
    text: 'Each competition is run by its organizer, and their rules apply. An entry counts only once the organizer accepts it, and they may decline or withdraw it.',
  },
  {
    title: 'Results are public',
    text: 'Start lists and results show your name, club or school, and your marks. They are published on EdgeTime and may be shared by the organizer and the press.',
  },
  {
    title: 'Your details',
    text: 'EdgeTime keeps your details to run competitions and show results. Your date of birth is used for age groups and is not shown publicly. You can ask us to correct or remove your details.',
  },
  {
    title: 'Fair play',
    text: 'Do not enter under someone else’s name or give false details. Accounts that do may be closed.',
  },
  {
    title: 'Changes',
    text: 'If these terms change, you will be asked to read and accept them again.',
  },
]
