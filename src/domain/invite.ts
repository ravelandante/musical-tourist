/** Keep in sync with inviteExpiry() in firestore.rules. */
export const INVITE_LIFETIME_DAYS = 7

export type InviteState = 'valid' | 'used' | 'expired'

export function inviteExpiresAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + INVITE_LIFETIME_DAYS * 24 * 60 * 60 * 1000)
}

export function inviteState(
  invite: { createdAt: Date; usedBy?: string | null },
  now: Date,
): InviteState {
  if (invite.usedBy) return 'used'
  return now.getTime() < inviteExpiresAt(invite.createdAt).getTime() ? 'valid' : 'expired'
}

/** An unguessable invite token: 128 random bits, base64url. */
export function newInviteToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}
