const baseDescription = 'Crafted with premium fabric and clean stitching for everyday comfort. Designed for durable wear, easy styling, and gift-friendly presentation.';

const categories = ['Hoodie', 'Sweatshirt', 'T-Shirt', 'Polo', 'Long Sleeve'];
const colors = ['Black', 'Navy', 'Heather Gray', 'Forest Green', 'Burgundy', 'White'];

export const masonProducts = Array.from({ length: 30 }, (_, index) => {
  const id = index + 1;
  const category = categories[index % categories.length];
  const color = colors[index % colors.length];
  const price = 24 + (index % 7) * 4 + (index % 3) * 0.99;
  const compareAt = price + 12;
  const slug = `mason-${category.toLowerCase().replace(/\s+/g, '-')}-${id}`;

  return {
    id,
    slug,
    name: `Mason ${category} ${id}`,
    category,
    color,
    brand: 'Modrue Style',
    price: Number(price.toFixed(2)),
    compareAtPrice: Number(compareAt.toFixed(2)),
    rating: Number((4.4 + (index % 5) * 0.1).toFixed(1)),
    reviewCount: 24 + id * 3,
    inStock: id % 9 !== 0,
    badge: index % 4 === 0 ? 'Best Seller' : index % 5 === 0 ? 'Limited' : '',
    shortDescription: `${category} in ${color} tone with balanced fit and soft hand-feel.`,
    description: `${baseDescription} This ${category.toLowerCase()} is finished in ${color.toLowerCase()} and tailored with a modern, unisex silhouette.`,
    images: [
      `https://picsum.photos/seed/mason-${id}-1/900/1100`,
      `https://picsum.photos/seed/mason-${id}-2/900/1100`,
      `https://picsum.photos/seed/mason-${id}-3/900/1100`
    ],
    tags: ['Giftable', 'Unisex', 'Premium Cotton', 'Easy Care'],
    sizes: ['S', 'M', 'L', 'XL', '2XL'],
    sku: `MSN-${String(id).padStart(4, '0')}`
  };
});

export const getProductBySlug = (slug) => masonProducts.find((product) => product.slug === slug);
