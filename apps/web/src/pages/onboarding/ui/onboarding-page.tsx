'use client';

import { useSession } from '@/entities/session';
import { RequireSession } from '@/features/auth';
import { OnboardingFlow } from '@/features/onboarding';

/** The first-login setup again, opened from settings. */
export function OnboardingPage() {
  const { data: session } = useSession();
  return (
    <RequireSession>{session && <OnboardingFlow userId={session.user.id} replay />}</RequireSession>
  );
}
