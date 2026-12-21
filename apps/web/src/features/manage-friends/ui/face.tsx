import { AvatarFace, type Avatar } from '@/entities/profile';
import { cn } from '@/shared/lib';

/** The friend's character face, with the first letter until it is drawn (or with no character). */
export function Face({
  nickname,
  avatar,
  className,
}: {
  nickname: string;
  avatar?: Record<string, string>;
  className?: string;
}) {
  return (
    <AvatarFace
      avatar={avatar as Avatar | undefined}
      className={cn('font-bold text-[#397ea9]', className)}
      fallback={nickname.slice(0, 1)}
    />
  );
}
