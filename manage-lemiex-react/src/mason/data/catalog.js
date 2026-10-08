import rawProducts from './wownine-products.json';

const decodeHtml = (text = '') =>
  text
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&hearts;/g, '♥')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const slugify = (value = '') =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const inferCategory = (name = '') => {
  const n = name.toLowerCase();
  if (n.includes('necklace')) return 'Necklace';
  if (n.includes('ring')) return 'Ring';
  if (n.includes('bracelet')) return 'Bracelet';
  if (n.includes('mug')) return 'Mug';
  if (n.includes('pillow')) return 'Home Decor';
  if (n.includes('blanket')) return 'Home Decor';
  if (n.includes('canvas')) return 'Wall Art';
  return 'Gift';
};

export const masonCatalog = rawProducts.map((item, index) => {
  const cleanName = decodeHtml(item.name || `Product ${index + 1}`);
  const slug = slugify(item.slug || cleanName || `item-${index + 1}`);
  const category = inferCategory(cleanName);
  const description = decodeHtml(item.description || '');

  return {
    id: index + 1,
    slug,
    sourceUrl: item.url,
    name: cleanName,
    description,
    shortDescription: description.slice(0, 180) + (description.length > 180 ? '...' : ''),
    sku: decodeHtml(item.sku || `WN-${index + 1}`),
    brand: decodeHtml(item.brand || 'Wownine'),
    category,
    price: typeof item.price === 'number' ? item.price : 29.99,
    compareAtPrice: Number(((typeof item.price === 'number' ? item.price : 29.99) * 1.35).toFixed(2)),
    currency: item.currency || 'USD',
    inStock: (item.availability || '').toLowerCase().includes('instock'),
    rating: item.rating_value ? Number(item.rating_value) : Number((4.4 + (index % 5) * 0.1).toFixed(1)),
    ratingCount: item.rating_count || 30 + index * 4,
    images: Array.isArray(item.images) && item.images.length ? item.images : ['https://picsum.photos/seed/wownine-fallback/1000/1000'],
    tags: ['Personalized', 'Gift', category]
  };
});

export const masonCategories = ['All', ...new Set(masonCatalog.map((item) => item.category))];

export const findMasonProduct = (slug) => masonCatalog.find((item) => item.slug === slug);
