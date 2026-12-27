import type { Prisma } from '../generated/prisma/client.js';

/** Days a user can sign in again to keep an account they asked to delete. */
export const ACCOUNT_RESTORE_DAYS = 30;
const RESTORE_MS = ACCOUNT_RESTORE_DAYS * 24 * 60 * 60 * 1000;

/** When an account whose deletion was asked at `requestedAt` is erased for good. */
export const accountPurgeAt = (requestedAt: Date): Date =>
  new Date(requestedAt.getTime() + RESTORE_MS);

/** Only accounts nobody asked to delete; other users never see one waiting to be erased. */
export const ACTIVE_USER = { deletionRequestedAt: null } as const;

/**
 * Finds or creates the user for a Google sign-in, inside the caller's transaction. Accounts
 * past the grace period are erased first, so a late return starts a new account; one still
 * within it comes back with all its records.
 */
export async function signInUser(
  tx: Prisma.TransactionClient,
  googleSub: string,
  now = new Date(),
): Promise<{ id: string; restored: boolean }> {
  await tx.user.deleteMany({
    where: { deletionRequestedAt: { lte: new Date(now.getTime() - RESTORE_MS) } },
  });
  const { count } = await tx.user.updateMany({
    where: { googleSub, deletionRequestedAt: { not: null } },
    data: { deletionRequestedAt: null },
  });
  const user = await tx.user.upsert({
    where: { googleSub },
    create: { googleSub },
    update: {},
    select: { id: true },
  });
  return { id: user.id, restored: count === 1 };
}
