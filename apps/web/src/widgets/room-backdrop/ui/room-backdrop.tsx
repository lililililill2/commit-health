'use client';

import { roomDesignOf, worldPicture } from '@/entities/room-design';
import { useWallet } from '@/features/shop';

/**
 * The world outside the user's room as the page background, with a frosted sheet under the
 * content so text stays readable; nothing while the room has no world. Put it inside a
 * `relative isolate` element: the sheet spreads a little past that element's edges.
 */
export function RoomBackdrop() {
  const { world } = roomDesignOf(useWallet().data?.equipped ?? []);
  if (!world) return null;
  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-20 bg-cover bg-center transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0"
        style={{ backgroundImage: `url(${worldPicture(world)})` }}
      />
      <div
        aria-hidden="true"
        className="absolute -inset-x-4 -inset-y-5 -z-10 rounded-[36px] border border-white/80 bg-gradient-to-b from-white/86 to-white/90 shadow-[0_12px_48px_rgb(31_51_71/0.18),inset_0_1px_0_rgb(255_255_255/0.95)] backdrop-blur-2xl backdrop-saturate-50 not-supports-[backdrop-filter:blur(1px)]:bg-white/95 not-supports-[backdrop-filter:blur(1px)]:bg-none xl:-inset-x-8"
      />
    </>
  );
}
