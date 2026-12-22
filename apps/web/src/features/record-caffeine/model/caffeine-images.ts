// Product photos in public/caffeine/, keyed by catalog id (apps/server caffeine-catalog.ts).
// Hot/iced and size variants of one menu share a photo.
const photoByProduct: Record<string, string> = {
  'starbucks-americano-iced-tall': 'starbucks-americano',
  'starbucks-latte-iced-tall': 'starbucks-latte',
  'starbucks-latte-hot-tall': 'starbucks-latte',
  'starbucks-cold-brew-tall': 'starbucks-cold-brew',
  'starbucks-vanilla-cream-cold-brew-tall': 'starbucks-vanilla-cream-cold-brew',
  'starbucks-dolce-cold-brew-tall': 'starbucks-dolce-cold-brew',
  'mega-americano-hot': 'mega-americano',
  'mega-big-americano-iced': 'mega-megaricano',
  'mega-honey-americano-hot': 'mega-honey-americano',
  'mega-honey-americano-iced': 'mega-honey-americano',
  'mega-espresso-hot': 'mega-espresso',
  'mega-latte-iced': 'mega-latte',
  'mega-latte-hot': 'mega-latte',
  'paik-americano-iced': 'paik-americano',
  'paik-americano-hot': 'paik-americano',
  'paik-latte-iced': 'paik-latte',
  'paik-latte-hot': 'paik-latte',
  'paik-original-coffee-iced': 'paik-original-coffee',
  'paik-original-coffee-hot': 'paik-original-coffee',
  'paik-extra-americano-iced': 'paik-extra-americano',
  'paik-extra-latte-iced': 'paik-extra-latte',
  'paik-peach-shot-iced-tea': 'paik-peach-shot-iced-tea',
  'ediya-americano-hot-l': 'ediya-americano',
  'ediya-americano-hot-ex': 'ediya-americano',
  'ediya-hazelnut-americano-hot-l': 'ediya-hazelnut-americano',
  'ediya-hazelnut-americano-hot-ex': 'ediya-hazelnut-americano',
  'ediya-hazelnut-americano-iced-l': 'ediya-hazelnut-americano',
  'ediya-hazelnut-americano-iced-ex': 'ediya-hazelnut-americano',
  'ediya-honey-white-americano-iced-l': 'ediya-honey-white-americano',
  'ediya-honey-white-americano-iced-ex': 'ediya-honey-white-americano',
  'hot6-original-250': 'hot6-original',
  'hot6-original-355': 'hot6-original',
  'hot6-zero-250': 'hot6-zero',
  'hot6-the-king-power-355': 'hot6-the-king-power',
  'hot6-the-king-force-355': 'hot6-the-king-force',
  'hot6-the-king-rush-355': 'hot6-the-king-rush',
  'hot6-the-king-zero-355': 'hot6-the-king-zero',
  'hot6-the-king-appleholic-355': 'hot6-the-king-appleholic',
  'hot6-the-king-crush-peach-355': 'hot6-the-king-crush-peach',
  'hot6-the-king-purple-grape-355': 'hot6-the-king-purple-grape',
  'hot6-the-king-frozen-blue-zero-355': 'hot6-the-king-frozen-blue-zero',
  'hot6-glow-apple-pomelo-355': 'hot6-glow-apple-pomelo',
  'hot6-glow-peach-apricot-355': 'hot6-glow-peach-apricot',
  'monster-original-355': 'monster-original',
  'monster-ultra-355': 'monster-ultra',
  'monster-ultra-citra-355': 'monster-ultra-citra',
  'monster-mango-loco-355': 'monster-mango-loco',
};

export function caffeinePhoto(productId: string) {
  const photo = photoByProduct[productId];
  return photo ? `/caffeine/${photo}.webp` : undefined;
}

export const caffeinePhotoFiles = [...new Set(Object.values(photoByProduct))];
export const caffeinePhotoProducts = Object.keys(photoByProduct);
