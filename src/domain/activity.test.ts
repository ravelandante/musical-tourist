import { describe, expect, it } from 'vitest'
import { describeActivity, type Activity } from './activity'

const NAMES: Record<string, string> = { alex: 'Alex', sam: 'Sam' }
const name = (uid: string) => NAMES[uid] ?? 'Someone'
const country = (code: string) => `[${code}]`
const at = new Date('2027-01-03T14:02:00Z')

const line = (entry: Omit<Activity, 'at'>) =>
  describeActivity({ ...entry, at } as Activity, name, country)

describe('describeActivity', () => {
  it('describes a spin and a re-roll with country labels', () => {
    expect(line({ type: 'spin', actorId: 'alex', payload: { country: 'PE' } })).toBe(
      'Alex spun [PE]',
    )
    expect(line({ type: 'reroll', actorId: 'alex', payload: { from: 'PE', to: 'MN' } })).toBe(
      'Alex re-rolled [PE] → [MN]',
    )
  })

  it('tells on-time and late submissions apart', () => {
    expect(line({ type: 'submit', actorId: 'sam', payload: { late: false } })).toBe('Sam submitted')
    expect(line({ type: 'submit', actorId: 'sam', payload: { late: true } })).toBe(
      'Sam submitted late',
    )
    expect(line({ type: 'late-edit', actorId: 'sam', payload: {} })).toBe(
      'Sam changed their song after the deadline',
    )
  })

  it('describes a link fix without giving the link', () => {
    expect(line({ type: 'link-fix', actorId: 'sam', payload: {} })).toBe(
      'Sam fixed their song’s link',
    )
  })

  it('names whose card was flipped', () => {
    expect(line({ type: 'flip', actorId: 'alex', payload: { ownerId: 'sam' } })).toBe(
      'Alex flipped Sam’s card',
    )
    expect(line({ type: 'flip', actorId: 'sam', payload: { ownerId: 'sam' } })).toBe(
      'Sam flipped their own card',
    )
  })

  it('describes a rating', () => {
    expect(line({ type: 'rate', actorId: 'sam', payload: {} })).toBe('Sam rated')
  })

  it('describes a change of turn order', () => {
    expect(line({ type: 'turn-order', actorId: 'sam', payload: {} })).toBe(
      'Sam changed the turn order',
    )
  })

  it('describes a change of rating categories', () => {
    expect(line({ type: 'categories', actorId: 'sam', payload: {} })).toBe(
      'Sam changed the rating categories, from the next spin on',
    )
  })

  it('falls back to the name lookup for unknown members', () => {
    expect(line({ type: 'rate', actorId: 'gone', payload: {} })).toBe('Someone rated')
  })

  it('names who an admin made the next spinner, and who it was', () => {
    expect(
      line({ type: 'next-spinner', actorId: 'alex', payload: { from: 'alex', to: 'sam' } }),
    ).toBe('Alex made Sam the next spinner, instead of Alex')
  })

  it('gives the old and new deadline of a move', () => {
    const time = (ms: number) => `<${new Date(ms).toISOString().slice(0, 10)}>`
    const entry = {
      type: 'deadline',
      actorId: 'alex',
      at,
      payload: {
        from: Date.parse('2027-01-10T14:00:00Z'),
        to: Date.parse('2027-01-13T18:00:00Z'),
      },
    } as Activity
    expect(describeActivity(entry, name, country, time)).toBe(
      'Alex moved the deadline from <2027-01-10> to <2027-01-13>',
    )
  })

  it('names whose cards an admin flipped all at once', () => {
    expect(
      line({ type: 'flip-all', actorId: 'alex', payload: { ownerIds: ['sam', 'alex'] } }),
    ).toBe('Alex flipped the remaining cards: Sam, Alex')
  })

  it('describes an early reveal of the ratings', () => {
    expect(line({ type: 'reveal-ratings', actorId: 'alex', payload: {} })).toBe(
      'Alex revealed the ratings early',
    )
  })

  it('describes a voided spin', () => {
    expect(line({ type: 'void', actorId: 'alex', payload: { round: 5, country: 'PE' } })).toBe(
      'Alex voided round 5’s spin of [PE]',
    )
  })
})
