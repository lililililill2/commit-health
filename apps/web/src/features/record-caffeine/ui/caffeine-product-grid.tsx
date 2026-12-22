import Image from 'next/image';

import { formatCaffeineMg, type CaffeineProduct } from '@/entities/caffeine';
import { cn } from '@/shared/lib';

import { caffeinePhoto } from '../model/caffeine-images';

interface CaffeineProductGridProps {
  products: readonly CaffeineProduct[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function CaffeineProductGrid({ products, selectedId, onSelect }: CaffeineProductGridProps) {
  return (
    <ul
      aria-label="음료 검색 결과"
      className="grid max-h-80 grid-cols-2 gap-2.5 overflow-y-auto overscroll-contain p-1 sm:max-h-[28rem] sm:grid-cols-3 lg:grid-cols-4"
    >
      {products.map((item) => {
        const photo = caffeinePhoto(item.id);
        return (
          <li key={item.id} className="min-w-0">
            <label className="relative block h-full cursor-pointer">
              <input
                type="radio"
                name="caffeine-product"
                value={item.id}
                checked={item.id === selectedId}
                onChange={() => onSelect(item.id)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  'flex h-full min-w-0 flex-col gap-2 rounded-xl border border-[#c9d6da] bg-white p-2 text-sm text-[#1b2a31] transition-colors hover:border-[#397ea9]/60 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#397ea9] peer-disabled:cursor-default sm:p-3',
                  item.id === selectedId && 'border-[#397ea9] bg-[#e3eef5]',
                )}
              >
                <span
                  aria-hidden="true"
                  className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-[#eef3f4]"
                >
                  {photo && (
                    <Image
                      src={photo}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 10rem, (min-width: 640px) 12rem, 45vw"
                      className="bg-white object-contain p-1"
                    />
                  )}
                </span>
                <span className="min-h-10 leading-5 font-medium break-keep">
                  {item.brand} {item.name}
                </span>
                <span className="mt-auto text-xs text-[#4a5f69]">{item.servingLabel}</span>
                <span className="text-xs whitespace-nowrap tabular-nums">
                  {formatCaffeineMg(item.caffeineMg)}
                </span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
