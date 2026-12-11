export const catalogSlice3Projections: Record<string, string> = {
  listing: 'SELECT * FROM catalog_listings WHERE id=?',
  category: 'SELECT * FROM catalog_categories WHERE id=?',
};
