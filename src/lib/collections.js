/** Merge editable collection rows with categories already used by live products. */
export function mergeCollections(managedCategories = [], products = []) {
  const productCategories = new Map();
  products.forEach((product) => {
    const name = product.category?.trim();
    if (!name) return;
    const key = name.toLowerCase();
    const current = productCategories.get(key) || { name, image_url: null, count: 0 };
    current.count += 1;
    current.image_url ||= product.image_url ?? null;
    productCategories.set(key, current);
  });

  const managed = managedCategories.map((category) => {
    const productCategory = productCategories.get(category.name.toLowerCase());
    return {
      ...category,
      count: productCategory?.count || 0,
      image_url: category.image_url || productCategory?.image_url || null,
    };
  });
  const managedNames = new Set(managedCategories.map((category) => category.name.toLowerCase()));
  const imported = [...productCategories.values()].filter((category) => !managedNames.has(category.name.toLowerCase()));

  if (!managed.length) return imported;
  return [...imported, ...managed.filter((category) => category.count > 0), ...managed.filter((category) => category.count === 0)];
}
