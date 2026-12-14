import { describe, expect, it } from 'vitest';
import { mergeCollections } from './collections';

describe('mergeCollections', () => {
  it('keeps existing product categories alongside editable collections', () => {
    const collections = mergeCollections(
      [
        { id: 'shirts', name: 'Shirts', image_url: null },
        { id: 'shoes', name: 'Shoes', image_url: null },
      ],
      [
        { category: 'shirts', image_url: '/shirt.jpg' },
        { category: 'Jackets', image_url: '/jacket.jpg' },
      ]
    );

    expect(collections.map(({ name }) => name)).toEqual(['Jackets', 'Shirts', 'Shoes']);
    expect(collections[0]).toMatchObject({ count: 1, image_url: '/jacket.jpg' });
    expect(collections[1]).toMatchObject({ count: 1, image_url: '/shirt.jpg' });
    expect(collections[2].count).toBe(0);
  });

  it('uses live product categories when no managed categories exist', () => {
    expect(mergeCollections([], [{ category: 'Outerwear' }])).toEqual([
      { name: 'Outerwear', image_url: null, count: 1 },
    ]);
  });
});
