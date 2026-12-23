/**
 * On-screen names for the two people in the space being shown: `mine` is the person listed
 * first (the signed-in user, or the first member when an admin views someone else's space).
 */
export type People = { mine: string; partner: string }

export const YOU_AND_PARTNER: People = { mine: 'You', partner: 'Partner' }

/** Heading for someone's task list: "Your tasks", "Partner's tasks", "alex's tasks". */
export function tasksTitle(name: string): string {
  return name === YOU_AND_PARTNER.mine ? 'Your tasks' : `${name}'s tasks`
}

/**
 * Names for a space's members (in join order) from their emails: the part before the @, or the
 * whole address when that alone wouldn't tell them apart.
 */
export function peopleFromEmails(emails: string[]): People {
  const [first = '', second] = emails
  if (second === undefined) return { mine: shortName(first), partner: YOU_AND_PARTNER.partner }
  const a = shortName(first)
  const b = shortName(second)
  return a.toLowerCase() === b.toLowerCase() ? { mine: first, partner: second } : { mine: a, partner: b }
}

function shortName(email: string): string {
  const at = email.indexOf('@')
  return at > 0 ? email.slice(0, at) : email
}
