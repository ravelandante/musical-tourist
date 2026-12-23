import { zonedParts } from '@/domain/time'

/** The machine-readable strips are two lines of 36 characters, as on smaller travel documents. */
export const MRZ_LENGTH = 36

/** Letters that don't come apart into a plain letter and an accent. */
const LETTERS: Record<string, string> = {
  Æ: 'AE',
  Œ: 'OE',
  Ø: 'O',
  Ł: 'L',
  Đ: 'D',
  Ð: 'D',
  Þ: 'TH',
  ẞ: 'SS',
  İ: 'I',
}

/**
 * Text as a passport's strip spells it: capitals without accents, `<` for spaces and hyphens,
 * apostrophes and full stops dropped. Letters with no Latin equivalent are left out.
 */
export function mrzText(text: string): string {
  return text
    .toUpperCase()
    .replace(/[ÆŒØŁĐÐÞẞİ]/g, (c) => LETTERS[c])
    .normalize('NFD')
    .replace(/[\p{M}'’.]/gu, '')
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<|<$/g, '')
}

/**
 * The check digit after a field: each character's value (0–9, A–Z as 10–35, `<` as 0) times
 * 7, 3, 1, 7, 3, 1…, added up, modulo 10.
 */
export function checkDigit(field: string): string {
  const weights = [7, 3, 1]
  let sum = 0
  Array.from(field).forEach((c, i) => {
    sum += (c === '<' ? 0 : parseInt(c, 36)) * weights[i % 3]
  })
  return String(sum % 10)
}

const checked = (field: string) => field + checkDigit(field)

const cut = (text: string, length: number) => text.slice(0, length).replace(/<$/, '')

const fill = (line: string) => line.slice(0, MRZ_LENGTH).padEnd(MRZ_LENGTH, '<')

/** YYMMDD in `tz`, or fillers for no date. */
function mrzDate(date: Date | null, tz: string): string {
  if (!date) return '<<<<<<'
  const { year, month, day } = zonedParts(date, tz)
  return [year % 100, month, day].map((n) => String(n).padStart(2, '0')).join('')
}

/** The room a long first name leaves for the second, if the second needs it. */
const SECOND_NAME_ROOM = 10

/** `FIRST<<SECOND`, the first cut before the second is squeezed out. */
function nameLine(prefix: string, first: string, second: string): string {
  const room = MRZ_LENGTH - prefix.length
  const b = mrzText(second)
  const kept = b ? 2 + Math.min(b.length, SECOND_NAME_ROOM) : 0
  return fill(`${prefix}${cut(mrzText(first), room - kept)}<<${b}`)
}

/** A round's strip: country and spinner; round number, country code, spin date and deadline. */
export function roundMrz(round: {
  number: number
  countryCode: string
  countryName: string
  spinnerName: string
  spunAt: Date
  deadline: Date
  tz: string
}): [string, string] {
  const { countryCode, tz } = round
  return [
    nameLine(`R<${countryCode}<`, round.countryName, round.spinnerName),
    fill(
      checked(String(round.number).padStart(3, '0')) +
        countryCode.padEnd(3, '<') +
        checked(mrzDate(round.spunAt, tz)) +
        checked(mrzDate(round.deadline, tz)),
    ),
  ]
}

/** A member's strip: group and name; their colour as the document number, and the date joined. */
export function memberMrz(member: {
  groupName: string
  name: string
  /** `#rrggbb` */
  colour: string
  joinedAt: Date | null
  tz: string
}): [string, string] {
  return [
    nameLine('P<', member.groupName, member.name),
    fill(
      checked(mrzText(member.colour).padEnd(6, '<')) +
        '<' +
        checked(mrzDate(member.joinedAt, member.tz)),
    ),
  ]
}
