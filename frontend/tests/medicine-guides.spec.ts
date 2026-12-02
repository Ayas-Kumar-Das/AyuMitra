/** Medicines page: generic-first suggestions, one-screen desktop layout, tabs and safety rules. */
import { test, expect, type Page } from '@playwright/test';

const paracetamol = {
  key: 'paracetamol',
  name: 'Paracetamol',
  ingredients: ['Paracetamol'],
  category: 'Pain relief',
  uses: ['Pain relief', 'Fever'],
  howItWorks: 'This medicine raises the pain threshold.',
  howToTake: ['Swallow this medicine with a glass of water.', 'Do not crush or chew the medicine.'],
  foodTiming: 'with or without food',
  foodNote: 'Can usually be taken with or without food.',
  sideEffects: ['Nausea', 'Stomach pain'],
  seriousSigns: null,
  warnings: {
    pregnancy: { verdict: 'Use with caution', note: 'Use only if your doctor advises it.' },
    breastfeeding: { verdict: 'Safe' },
    liver: { verdict: 'Unsafe' },
  },
  strengths: [
    { strength: '500mg', form: 'Tablet', brandCount: 243 },
    { strength: '650mg', form: 'Tablet', brandCount: 552 },
  ],
  forms: ['Tablet', 'Syrup'],
  habitForming: false,
  brandCount: 1916,
  brands: [
    { name: 'Dolo 650 Tablet', strength: '650mg' },
    { name: 'Calpol 500mg Tablet', strength: '500mg' },
  ],
  imageUrl: null,
  sources: ['Extensive A–Z Medicines Dataset of India'],
  reviewed: {
    uses: 'Helps ease mild pain and fever.',
    precautions: 'Check cold and pain products for the same ingredient.',
    urgentSigns: null,
    sourceUrl: 'https://www.nhs.uk/medicines/paracetamol-for-adults/',
    drugRegistryUrl: 'javascript:alert(1)',
  },
};

async function mockMedicines(page: Page) {
  await page.route('**/api/medicines/everyday', (route) =>
    route.fulfill({
      json: {
        groups: [
          {
            title: 'Fever & pain',
            items: [{ key: 'paracetamol', name: 'Paracetamol', brandCount: 1916 }],
          },
        ],
      },
    }),
  );
  await page.route('**/api/medicines/suggest?*', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q')?.toLowerCase() ?? '';
    return route.fulfill({
      json: q.startsWith('dolo')
        ? {
            results: [
              {
                key: 'paracetamol',
                name: 'Paracetamol',
                category: 'Pain relief',
                brandCount: 1916,
                matchedBrand: 'Dolo 650 Tablet',
              },
            ],
            fuzzy: false,
          }
        : {
            results: [],
            fuzzy: true,
            hint: 'Try the generic (ingredient) name printed on the strip, such as Paracetamol instead of a brand name.',
          },
    });
  });
  await page.route('**/api/medicines/generic?*', (route) =>
    route.fulfill({ json: { medicine: paracetamol } }),
  );
}

test('a brand search shows one generic suggestion and opens the medicine on one desktop screen', async ({
  page,
}) => {
  await mockMedicines(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/medicines');
  const search = page.getByRole('combobox', { name: 'Search medicines by brand or generic name' });
  await search.fill('dolo');
  const options = page.getByRole('option');
  await expect(options).toHaveCount(1);
  await expect(options.first()).toContainText('Sold as Dolo 650 Tablet');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Paracetamol', level: 2 })).toBeVisible();
  await expect(search).toHaveValue('Dolo 650 Tablet');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.getByText('Helps ease mild pain and fever.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
    true,
  );

  await page.getByRole('tab', { name: 'How to take' }).click();
  await expect(page.getByText('Can usually be taken with or without food.')).toBeVisible();
  await expect(page.getByText(/Your doctor decides the dose/)).toBeVisible();

  await page.getByRole('tab', { name: 'Brands & strengths' }).click();
  await expect(
    page.locator('.medicine-strengths').getByText('650mg', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Calpol 500mg Tablet')).toBeVisible();

  await page.getByRole('tab', { name: 'Safety' }).click();
  await expect(page.getByText('Unsafe')).toHaveClass(/is-unsafe/);
  await expect(page.getByRole('link', { name: 'Official medicine reference' })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  );
  // A non-web link from the data is never rendered.
  await expect(page.getByRole('link', { name: 'ABDM drug registry' })).toHaveCount(0);
});

test('an unknown name suggests searching by the generic name instead', async ({ page }) => {
  await mockMedicines(page);
  await page.goto('/medicines');
  await page
    .getByRole('combobox', { name: 'Search medicines by brand or generic name' })
    .fill('qwertyx');
  await expect(page.getByText(/generic \(ingredient\) name printed on the strip/)).toBeVisible();
});

test('everyday medicines open from the home list', async ({ page }) => {
  await mockMedicines(page);
  await page.goto('/medicines');
  await page.getByRole('button', { name: 'Paracetamol' }).click();
  await expect(page.getByRole('heading', { name: 'Paracetamol', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Paracetamol' })).toHaveAttribute(
    'aria-current',
    'true',
  );
});
