import { expect, it } from 'vitest';
import { renderCatalog } from '../../scripts/catalog-text';
import { catalog } from '../../src/catalog';

// `npm run docs:catalog` writes the file. Everywhere else this fails if the two have drifted apart.
it('docs/CATALOG.md matches the catalog', async () => {
  await expect(renderCatalog(catalog)).toMatchFileSnapshot('../../docs/CATALOG.md');
});
