import { describe, expect, it } from 'vitest'
import { peopleFromEmails, tasksTitle, YOU_AND_PARTNER } from './people'

describe('peopleFromEmails', () => {
  it('uses the part before the @', () => {
    expect(peopleFromEmails(['alex@example.com', 'sam@example.org'])).toEqual({ mine: 'alex', partner: 'sam' })
  })

  it('falls back to full addresses when the short names match', () => {
    expect(peopleFromEmails(['Alex@example.com', 'alex@example.org'])).toEqual({
      mine: 'Alex@example.com',
      partner: 'alex@example.org',
    })
  })

  it('names the missing partner generically', () => {
    expect(peopleFromEmails(['alex@example.com'])).toEqual({ mine: 'alex', partner: 'Partner' })
  })
})

describe('tasksTitle', () => {
  it('reads naturally for you and for a name', () => {
    expect(tasksTitle(YOU_AND_PARTNER.mine)).toBe('Your tasks')
    expect(tasksTitle(YOU_AND_PARTNER.partner)).toBe("Partner's tasks")
    expect(tasksTitle('alex')).toBe("alex's tasks")
  })
})
