import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { DigitalProductsService } from './digital-products.service';

describe('new library PDFs', () => {
  it('lists both supplied PDFs as available for free without claiming EPUB availability', () => {
    process.env.DIGITAL_PRODUCTS_DIR = resolve(__dirname, '../../../../../storage/digital-products');
    const catalog = new DigitalProductsService({} as never).catalog();
    for (const slug of ['a-verdade-e-mais-louca-do-que-parece', 'o-livro-de-urantia']) {
      const book = catalog.find((item) => item.slug === slug);
      expect(book?.prices.PDF).toBe(0);
      expect(book?.available).toEqual({PDF: true, KINDLE: false});
    }
  });
});
