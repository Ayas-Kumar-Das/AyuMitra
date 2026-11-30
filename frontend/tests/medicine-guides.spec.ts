/** Verifies no-scroll guides and the three requested popover dismissal paths. */
import { test, expect } from '@playwright/test';
// @ts-expect-error Shared fixture is backend JavaScript.
import { householdGuides } from '../../backend/src/medicines/household-guides.js';

test('complete cards dismiss autocomplete and remain readable across screen sizes', async ({
  page,
}, info) => {
  const seed = householdGuides.find((row: { aliases: string[] }) =>
    row.aliases.includes('Combiflam'),
  )!;
  const guide = { ...seed, name: 'Combiflam' };
  await page.route('**/api/medicines/search?*', (route) =>
    route.fulfill({ json: { results: [guide] } }),
  );
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [320, 568],
    [1024, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/medicines');
    const input = page.getByRole('searchbox');
    await input.fill('Combiflam');
    const suggestions = page.getByLabel('Medicine suggestions');
    await expect(suggestions).toBeVisible();
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toHaveCount(
      0,
    );
    await expect(page.locator('.medicine-guide-results')).toHaveAttribute(
      'data-obscured',
      'true',
    );
    await page.getByRole('heading', { name: 'Medicines', exact: true }).click();
    await expect(suggestions).toHaveCount(0);
    await input.click();
    await expect(suggestions).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(suggestions).toHaveCount(0);
    await input.click();
    await expect(suggestions).toBeVisible();
    await input.press('Enter');
    await expect(suggestions).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Combiflam', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.medicine-guide-card')).toHaveCount(5);
    const compact = width < 768 || height < 700;
    if (compact)
      await page
        .getByRole('button', { name: 'Possible side effects', exact: true })
        .click();
    await expect(
      page.getByText('Stomach burning or pain', { exact: true }),
    ).toBeVisible();
    if (compact)
      await page
        .getByRole('button', { name: 'When to get urgent help', exact: true })
        .click();
    const reference = page.getByRole('link', { name: 'Official medicine reference' });
    await expect(reference).toBeVisible();
    await expect(reference).toHaveAttribute('href', guide.sourceUrl);
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      viewport: innerHeight,
      scrollbars: [...document.querySelectorAll('.medicine-guide-page *')].filter(
        (el) => {
          const style = getComputedStyle(el);
          return /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight;
        },
      ).length,
      cardBottom: Math.max(
        ...[...document.querySelectorAll('.medicine-guide-card')].map(
          (el) => el.getBoundingClientRect().bottom,
        ),
      ),
    }));
    expect(dimensions.width).toBeLessThanOrEqual(width);
    expect(dimensions.scrollbars).toBe(0);
    if (width >= 768 && height >= 700)
      expect(dimensions.cardBottom).toBeLessThanOrEqual(height);
    await page.screenshot({
      path: info.outputPath('medicine-guide-' + width + 'x' + height + '.png'),
    });
  }
});

test('complete warning text is visible without mini-pagination or clipped panels', async ({
  page,
}) => {
  const warning = Array.from(
    { length: 30 },
    (_, i) => 'Warning statement ' + i + ' must remain available.',
  ).join(' ');
  const guide = { ...householdGuides[0], urgentSigns: [warning] };
  await page.route('**/api/medicines/search?*', (route) =>
    route.fulfill({ json: { results: [guide] } }),
  );
  await page.goto('/medicines');
  await page.getByRole('searchbox').fill('para');
  await expect(page.getByLabel('Medicine suggestions')).toBeVisible();
  await page.getByRole('searchbox').press('Enter');
  const card = page.locator('.medicine-guide-card').last();
  await expect(card).toContainText('Warning statement 29 must remain available.');
  await expect(page.locator('.medicine-text-pages')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Next .* page/ })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 568 });
  await page
    .getByRole('button', { name: 'When to get urgent help', exact: true })
    .click();
  await expect(card).toContainText(warning);
  expect(await card.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
});

test('direct hero chat and voice actions stay visible with custom tooltips', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Open text chat', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Open voice chat', exact: true }),
  ).toBeVisible();
  await expect(page.locator('[title]')).toHaveCount(0);
});

test('explore choices open catalog guides with strength guidance and official registry links', async ({
  page,
}, info) => {
  const guide = {
    ...householdGuides[0],
    id: 'catalog-pacimol-650-tablet',
    name: 'Pacimol 650 Tablet',
    genericName: 'Paracetamol',
    catalogComposition: 'Paracetamol (650mg)',
    strengthNote: '650mg · tablets.',
    prescriptionStatus:
      'Commonly available over-the-counter (OTC) — still follow pack limits',
    prescriptionCategory: 'common-otc',
    drugRegistryUrl: 'https://drugregistry.abdm.gov.in',
  };
  await page.route('**/api/medicines/search?*', (route) =>
    route.fulfill({ json: { results: [guide] } }),
  );
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/medicines');
    await expect(
      page.getByRole('heading', { name: 'Common Household Medicines' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fever & Pain' })).toBeVisible();
    for (const card of await page.locator('.medicine-explore-grid article').all()) {
      await card.scrollIntoViewIfNeeded();
      const bounds = await card.boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
      expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await expect(
      page.getByText(
        'Check your pack’s ingredients. For understanding, not choosing treatment or changing prescriptions.',
      ),
    ).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath('medicine-explore-' + width + '.png'),
    });
    await page.getByRole('button', { name: 'Pacimol 650', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: guide.name, exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Common OTC', { exact: true })).toBeVisible();
    const card = page.locator('.medicine-guide-card').first();
    const all = await card.innerText();
    expect(all).toContain('650mg');
    expect(all.indexOf(guide.uses)).toBeLessThan(all.indexOf(guide.strengthNote));
    await expect(page.locator('.medicine-text-pages')).toHaveCount(0);
    if (width < 768)
      await page
        .getByRole('button', { name: 'When to get urgent help', exact: true })
        .click();
    await expect(page.getByRole('link', { name: 'ABDM Drug Registry' })).toHaveAttribute(
      'href',
      'https://drugregistry.abdm.gov.in/',
    );
    const bottom = await page
      .locator('.medicine-guide-card')
      .last()
      .evaluate((el) => el.getBoundingClientRect().bottom);
    expect(bottom).toBeLessThanOrEqual(
      await page.evaluate(() => document.documentElement.scrollHeight),
    );
    await page.screenshot({
      path: info.outputPath('medicine-catalog-guide-' + width + '.png'),
    });
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(
      page.getByRole('heading', { name: 'Common Household Medicines' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: guide.name, exact: true }),
    ).toHaveCount(0);
  }
});

test('grouped suggestions and selected header show composition and matching brands without duplicate badges', async ({
  page,
}, info) => {
  const guide = {
    ...householdGuides.find((g: { id: string }) => g.id === 'pan-d'),
    id: 'pan-d-group',
    name: 'Pan-D',
    compositionSubtitle: 'Domperidone (30mg) + Pantoprazole (40mg)',
    catalogName: 'Pan-D Capsule PR',
    searchTerm: 'Pan-D Capsule PR',
    strengthNote: '30mg + 40mg · modified-release capsules.',
    prescriptionCategory: 'prescription',
    brandExamples: [
      'Pan-D Capsule PR',
      'Pantocid-D Capsule PR',
      'Pantop-D Capsule PR',
      'Pansec-D Capsule PR',
      'Example-D Capsule PR',
      'Another-D Capsule PR',
    ],
  };
  await page.route('**/api/medicines/search?*', (route) =>
    route.fulfill({ json: { results: [guide] } }),
  );
  await page.goto('/medicines');
  await page.getByRole('searchbox').fill('pand');
  const suggestions = page.getByLabel('Medicine suggestions');
  await expect(suggestions.getByRole('button')).toHaveCount(1);
  await expect(suggestions).toContainText('Pantocid-D Capsule PR');
  await suggestions.getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'Pan-D', exact: true })).toBeVisible();
  await expect(page.getByLabel('Same-ingredient Indian brands')).toContainText(
    'Pantop-D Capsule PR',
  );
  await expect(page.getByText('Prescription medicine', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Status unverified', { exact: true })).toHaveCount(0);
  await expect(page.locator('.medicine-guide-card').first()).toContainText(
    'Relieves Acidity or stomach burning and acid reflux',
  );
  const bottom = await page
    .locator('.medicine-guide-card')
    .last()
    .evaluate((el) => el.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.scrollHeight),
  );
  await page.screenshot({ path: info.outputPath('medicine-grouped-guide.png') });
  await expect(page.locator('.medicine-text-pages')).toHaveCount(0);
});

test('long ingredient dropdown stays bounded with a thin scrollbar and an inset Medicines logo', async ({
  page,
}, info) => {
  const results = Array.from({ length: 6 }, (_, index) => ({
    ...householdGuides[0],
    id: 'ingredient-' + index,
    name: index ? 'Ingredient ' + index : 'Pan-D',
    compositionSubtitle: 'Pantoprazole (20mg · 40mg · 80mg)',
    brandExamples: Array.from(
      { length: 6 },
      (_, brand) => 'Matching brand ' + index + '-' + brand + ' tablets',
    ),
  }));
  await page.route('**/api/medicines/search?*', (route) =>
    route.fulfill({ json: { results } }),
  );
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/medicines');
    await page.getByRole('searchbox').fill('pan-');
    const dropdown = page.getByLabel('Medicine suggestions');
    await expect(dropdown).toBeVisible();
    await expect(dropdown.getByRole('button')).toHaveCount(6);
    const box = await dropdown.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(height * 0.56 + 1);
    expect(box!.y + box!.height).toBeLessThan(height - 12);
    const style = await dropdown.evaluate((el) => ({
      overflow: getComputedStyle(el).overflowY,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      bar: getComputedStyle(el, '::-webkit-scrollbar').width,
    }));
    expect(style.overflow).toBe('auto');
    expect(style.scrollHeight).toBeGreaterThan(style.clientHeight);
    expect(style.bar).toBe('5px');
    const logo = await page.locator('.site-header .brand-image').boundingBox();
    expect(logo!.x).toBeGreaterThanOrEqual(12);
    expect(logo!.y).toBeGreaterThanOrEqual(12);
    expect(logo!.width).toBeCloseTo(160.48, 0);
    await page.screenshot({
      path: info.outputPath('ingredient-dropdown-' + width + '.png'),
    });
    await page.keyboard.press('Escape');
    await expect(dropdown).toHaveCount(0);
  }
});
test('curated suggestions appear before the API and repeat lookups use the frontend cache', async ({
  page,
}) => {
  const guide = {
    ...householdGuides.find((row: { aliases: string[] }) =>
      row.aliases.includes('Dolo 650'),
    )!,
    name: 'Dolo 650',
    genericName: 'Paracetamol',
  };
  let requests = 0,
    release: () => void = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/medicines/search?*', async (route) => {
    requests++;
    await delayed;
    await route.fulfill({ json: { results: [guide] } });
  });
  await page.goto('/medicines');
  const input = page.getByRole('searchbox');
  await input.fill('Dolo');
  const suggestion = page
    .getByLabel('Medicine suggestions')
    .getByRole('button', { name: 'Dolo 650' });
  try {
    await expect(suggestion).toBeVisible();
    await expect.poll(() => requests).toBe(1);
  } finally {
    release();
  }
  await expect(suggestion.getByText('Paracetamol', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await input.fill('Dolo');
  await expect(suggestion.getByText('Paracetamol', { exact: true })).toBeVisible();
  expect(requests).toBe(1);
});

test('patient guide compares medicines and warns about shared ingredients', async ({
  page,
}, info) => {
  const base = {
    ...householdGuides[0],
    howToTake: 'Follow your exact pack and doctor instructions.',
    therapeuticCategory: 'Pain & fever relief',
    prescriptionCategory: 'common-otc',
  };
  await page.route('**/api/medicines/search?*', async (route) => {
    const name = new URL(route.request().url()).searchParams.get('q') ?? '';
    const combo = name.toLowerCase().includes('combiflam');
    await route.fulfill({
      json: {
        results: [
          {
            ...base,
            id: combo ? 'combo' : 'dolo',
            name: combo ? 'Combiflam' : 'Dolo 650',
            genericName: combo ? 'Ibuprofen + Paracetamol' : 'Paracetamol',
            activeIngredients: combo ? ['ibuprofen', 'paracetamol'] : ['paracetamol'],
            habitForming: combo,
          },
        ],
      },
    });
  });
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/medicines');
    const input = page.getByRole('searchbox');
    await input.fill('Dolo 650');
    await expect(page.getByLabel('Medicine suggestions')).toBeVisible();
    await input.press('Enter');
    await page
      .getByRole('button', { name: '+ Check with another medicine', exact: true })
      .click();
    await input.fill('Combiflam');
    await expect(page.getByLabel('Medicine suggestions')).toBeVisible();
    await input.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'Combiflam', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: '+ Check with another medicine', exact: true })
      .click();
    await expect(page.getByLabel('Check medicines together')).toContainText(
      'accidentally double your dose',
    );
    await expect(page.locator('.medicine-guide-card')).toHaveCount(5);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: info.outputPath('patient-comparison-' + width + '.png'),
      fullPage: true,
    });
  }
});
