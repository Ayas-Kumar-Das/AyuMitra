// Matches medicine brands to active ingredients and joins them to patient-friendly guides. The
// Medicines page uses the grouped results, and AyuTann chat can use reviewed details for a
// medicine the user mentions.
/** Bridges exact Indian catalog compositions to public patient education.
 * Unknown ingredients remain explicitly incomplete; an available brand mapping
 * is not evidence for invented uses, interactions or legal schedule status.
 */
import { createIndianMedicineCatalog } from './indian-medicine-catalog.js';
import {
  medicineGuides,
  createMedicineGuides,
  reportedMedicationContext,
  normalizeMedicine,
} from './medicine-guides.js';
import { ingredientNames, formulationDetails } from './medicine-formulation.js';
import {
  medicineSearchKey,
  groupCatalogRows,
  ingredientSetKey,
  brandTitle,
  brandExampleTitle,
  groupVariations,
} from './medicine-search-groups.js';
import {
  activeIngredients,
  normalizedIngredient,
  plainMedicineLanguage,
  howToTake,
  therapeuticCategory,
  sameIngredients,
  withDuplicateIngredients,
} from './plain-medicine-language.js';
import { genericKey } from './medicine-generic-key.js';
const saltAliases = {
  acetaminophen: 'paracetamol',
  'metformin hydrochloride': 'metformin',
  'cetirizine hydrochloride': 'cetirizine',
  'cetirizine dihydrochloride': 'cetirizine',
  'levocetirizine dihydrochloride': 'levocetirizine',
  'fexofenadine hydrochloride': 'fexofenadine',
  'ondansetron hydrochloride': 'ondansetron',
  'dicyclomine hydrochloride': 'dicyclomine',
  'pantoprazole sodium': 'pantoprazole',
  'diclofenac sodium': 'diclofenac',
  'atorvastatin calcium': 'atorvastatin',
  'potassium clavulanate': 'clavulanic acid',
  'clavulanic acid potassium salt': 'clavulanic acid',
};
const ingredientKey = (value) => {
  const key = normalizeMedicine(value);
  return normalizedIngredient(saltAliases[key] ?? key);
};
export function createPatientMedicineSearch({
  env = process.env,
  catalog = createIndianMedicineCatalog({ env }),
  guides,
  externalLookup = true,
  generics,
} = {}) {
  const store = () => guides ?? medicineGuides();
  // Adds the generic medicine library's compact facts (food timing, side effects, who should be
  // careful) to each matched medicine for AyuTann. Loaded lazily to avoid a module cycle, and
  // skipped quietly when the library is not connected.
  async function withLibraryFacts(items) {
    try {
      const library = generics ?? (await import('./medicine-generics.js')).medicineGenerics();
      if (!library.configured) return items;
      const keyOf = (item) =>
        genericKey(item.genericName ?? item.catalogComposition ?? item.name ?? '');
      const facts = await library.chatFacts(items.map(keyOf));
      return items.map((item) =>
        facts.has(keyOf(item)) ? { ...item, library: facts.get(keyOf(item)) } : item,
      );
    } catch {
      return items;
    }
  }
  function decorate(
    guide,
    name = guide.name,
    composition = guide.catalogComposition ?? guide.genericName ?? guide.name,
  ) {
    return {
      ...guide,
      name,
      ...formulationDetails(name, composition, guide.genericName ?? composition),
      strengthNote: groupVariations([{ name, salt_composition: composition }])
        .strengthNote,
      howToTake: guide.howToTake ?? howToTake(name, composition, guide.habitForming),
      habitForming: guide.habitForming === true,
      activeIngredients: activeIngredients(composition),
    };
  }
  // Match the catalog ingredients against reviewed guides and flag incomplete coverage.
  async function fromCatalog(row, { external = false } = {}) {
    const names = ingredientNames(row.salt_composition),
      key = names.map(ingredientKey).sort().join('|');
    const cache = store();
    const local = cache.allGuides().find(
      (guide) =>
        ['reviewed-summary', 'source-grounded-summary', 'label-excerpt'].includes(
          guide.status,
        ) &&
        ingredientNames(guide.genericName ?? guide.name)
          .map(ingredientKey)
          .sort()
          .join('|') === key,
    );
    let guide = local;
    if (!guide) {
      const components = await Promise.all(
        names.slice(0, 4).map(async (name) => {
          const known = cache
            .allGuides()
            .find((g) => ingredientKey(g.genericName ?? g.name) === ingredientKey(name));
          return {
            ingredient: name,
            guide:
              known ?? (external && names.length <= 4 ? await cache.lookup(name) : null),
          };
        }),
      );
      const known = components.filter((item) =>
          ['reviewed-summary', 'source-grounded-summary', 'label-excerpt'].includes(
            item.guide?.status,
          ),
        ),
        missing = components
          .filter(
            (item) =>
              !['reviewed-summary', 'source-grounded-summary', 'label-excerpt'].includes(
                item.guide?.status,
              ),
          )
          .map((item) => item.ingredient);
      if (names.length > 4) missing.push(...names.slice(4));
      if (names.length === 1 && known.length === 1) guide = known[0].guide;
      else
        guide = {
          id: 'catalog-' + normalizeMedicine(row.name).replaceAll(' ', '-'),
          name: row.name,
          genericName: names.join(' + '),
          aliases: [row.name],
          uses: known.length
            ? 'Known ingredients: ' +
              known
                .map(
                  ({ ingredient, guide: g }) =>
                    ingredient +
                    ' ' +
                    g.uses
                      .split(/(?<=[.!?])\s/)[0]
                      .replace(/^[A-Z]/, (c) => c.toLowerCase())
                      .replace(/[.!?]$/, ''),
                )
                .join('; ') +
              '. Uses of the full combination are not confirmed here.'
            : 'Uses are not confirmed for this ingredient combination.',
          sideEffects: known.length
            ? [
                ...new Set(known.flatMap((item) => item.guide.sideEffects)),
                ...(missing.length
                  ? [
                      'Effects of ' +
                        missing.join(', ') +
                        ' and the full combination are not verified here.',
                    ]
                  : []),
              ]
            : [
                'A reliable side-effect summary is not available for this product. Ask a pharmacist and read the official label.',
              ],
          precautions: known.length
            ? [...new Set(known.map((item) => item.guide.precautions))].join(' ')
            : 'Check suitability and interactions for the exact product before use.',
          urgentSigns: [
            ...new Set(known.flatMap((item) => item.guide.urgentSigns ?? [])),
            'For breathing trouble, facial swelling, collapse or a severe blistering rash, seek urgent help.',
          ],
          sourceUrl:
            known[0]?.guide.sourceUrl ??
            'https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=' +
              encodeURIComponent(names.join(' ')),
          sources: known.map(({ ingredient, guide: g }) => ({
            ingredient,
            url: g.sourceUrl,
          })),
          status: known.length ? 'ingredient-references' : 'guide-unavailable',
          guideCoverage: known.length ? 'partial' : 'unavailable',
          unverifiedIngredients: missing,
        };
    }
    const result = {
      ...decorate(
        { ...guide, genericName: names.join(' + ') },
        row.name,
        row.salt_composition,
      ),
      id: 'catalog-' + normalizeMedicine(row.name).replaceAll(' ', '-'),
      catalogComposition: row.salt_composition,
      catalogSource: 'public.indian_medicines',
      howToTake: howToTake(row.name, row.salt_composition, row.habit_forming === true),
      habitForming: row.habit_forming === true,
      therapeuticCategory: therapeuticCategory(row.therapeutic_class),
      imageUrl: /^https:\/\//i.test(row.image_url ?? '') ? row.image_url : undefined,
      guideCoverage:
        guide.guideCoverage ??
        (guide.status === 'reviewed-summary' ? 'ingredient-guide' : 'unreviewed-label'),
      formulationUnconfirmed: false,
    };
    if (
      !local &&
      (row.catalog_uses || row.catalog_side_effects) &&
      !['reviewed-summary', 'source-grounded-summary', 'label-excerpt'].includes(
        guide.status,
      )
    ) {
      result.uses = row.catalog_uses
        ? plainMedicineLanguage(row.catalog_uses)
        : result.uses;
      result.sideEffects = row.catalog_side_effects
        ? [plainMedicineLanguage(row.catalog_side_effects)]
        : result.sideEffects;
      result.status = 'catalog-summary';
      result.guideCoverage = 'catalog-summary';
      result.sourceUrl =
        'https://www.kaggle.com/datasets/shudhanshusingh/az-medicine-dataset-of-india';
      result.precautions +=
        ' Dataset summary; check the current product leaflet and pharmacist. This is not an interaction or prescribing assessment.';
    }
    if (result.habitForming)
      result.precautions +=
        ' Can become addictive — take only as prescribed. Do not stop suddenly; ask your doctor about tapering.';
    if (Array.isArray(row.substitutes) && row.substitutes.length) {
      const names = row.substitutes.slice(0, 5);
      const exact = catalog.exactProducts
        ? await catalog.exactProducts(names)
        : (await Promise.all(names.map((name) => catalog.search(name)))).flat();
      result.verifiedSubstitutes = row.substitutes
        .slice(0, 5)
        .filter((name) =>
          exact.some(
            (alternative) =>
              normalizeMedicine(alternative.name) === normalizeMedicine(name) &&
              sameIngredients(row.salt_composition, alternative.salt_composition),
          ),
        );
    }
    // Retain the exact product name only. Never alias a whole family to one
    // strength/combination. Unverified guide records cannot become reviewed facts.
    if (external) cache.saveGuide({ ...result, aliases: [row.name] });
    return result;
  }
  async function resolveSearch(text) {
    const key = medicineSearchKey(text),
      known = store()
        .allGuides()
        .filter((g) => g.status === 'reviewed-summary');
    const trailing = /[-–—]\s*$/.test(text)
      ? known
          .flatMap((g) => g.aliases ?? [])
          .filter(
            (alias) =>
              medicineSearchKey(alias).startsWith(key) && /[-–—][a-z]/i.test(alias),
          )
          .sort((a, b) => a.length - b.length)[0]
      : null;
    const generic = !trailing
      ? known.find(
          (g) =>
            ingredientNames(g.genericName ?? g.name).length === 1 &&
            medicineSearchKey(g.genericName ?? g.name).startsWith(key),
        )
      : null;
    const rows = await catalog.search(trailing ?? text);
    const groups = groupCatalogRows(
      rows,
      generic ? ingredientSetKey(generic.genericName ?? generic.name) : undefined,
    );
    // Keep spelling suggestions separate when the catalog has no confirmed match.
    if (!groups.length) {
      const local = await store().search(trailing ?? text, {
        external: externalLookup && rows.length === 0,
      });
      if (!local.length) return local;
      return [
        ...new Map(
          local.map((g) => [
            ingredientSetKey(g.genericName ?? g.name),
            decorate(
              g,
              generic &&
                ingredientSetKey(g.genericName ?? g.name) ===
                  ingredientSetKey(generic.genericName ?? generic.name)
                ? generic.genericName
                : g.name,
            ),
          ]),
        ).values(),
      ].slice(0, 6);
    }
    const [extras, groupGuides] = await Promise.all([
      catalog.matchingBrands?.(groups.map((group) => group.row.salt_composition)) ?? [],
      Promise.all(
        groups.map((group) =>
          fromCatalog(group.row, {
            external:
              externalLookup &&
              medicineSearchKey(text) === medicineSearchKey(group.row.name),
          }),
        ),
      ),
    ]);
    return groups.map((group, index) => {
      const guide = groupGuides[index];
      const matching = [
        ...group.rows,
        ...extras.filter((row) => ingredientSetKey(row.salt_composition) === group.key),
      ];
      const ingredientTitle =
        generic && ingredientSetKey(generic.genericName ?? generic.name) === group.key;
      const priority = [
        'pand',
        'pantocidd',
        'pantopd',
        'pansecd',
        'pan',
        'panpure',
        'pantop',
        'pantocid',
        'dolo',
        'calpol',
        'pacimol',
        'paracip',
        'crocin',
        'azee',
        'azithral',
        'cetzine',
        'zyrtec',
      ];
      const familiar = new Set(
        known.flatMap((g) => g.aliases ?? []).map(medicineSearchKey),
      );
      const rank = (row) => {
        const index = priority.indexOf(medicineSearchKey(brandTitle(row.name)));
        return index < 0 ? 100 : index;
      };
      const examples = [
        ...(ingredientTitle ? [] : [group.row]),
        ...matching
          .slice()
          .sort(
            (a, b) =>
              rank(a) - rank(b) ||
              Number(familiar.has(medicineSearchKey(brandExampleTitle(b.name)))) -
                Number(familiar.has(medicineSearchKey(brandExampleTitle(a.name)))) ||
              a.name.length - b.name.length,
          ),
      ];
      const brands = new Map();
      for (const row of examples) {
        const family = medicineSearchKey(brandTitle(row.name));
        if (!brands.has(family)) brands.set(family, brandExampleTitle(row.name));
      }
      return {
        ...guide,
        ...groupVariations(matching),
        habitForming:
          matching.some((row) => row.habit_forming === true) || guide.habitForming,
        howToTake: howToTake(
          group.row.name,
          group.row.salt_composition,
          matching.some((row) => row.habit_forming === true),
        ),
        id: 'ingredients-' + group.key,
        name: ingredientTitle
          ? (generic.genericName ?? generic.name)
          : brandTitle(group.row.name),
        catalogName: group.row.name,
        searchTerm: ingredientTitle
          ? (generic.genericName ?? generic.name)
          : (trailing ?? text),
        brandExamples: [...brands.values()].slice(0, 6),
        formulationUnconfirmed: true,
      };
    });
  }
  // Cache completed guide responses and share concurrent requests for the same query.
  const responses = new Map(),
    searching = new Map();
  return {
    get catalogStatus() {
      return catalog.status;
    },
    async search(text) {
      const key = text.trim();
      const cached = responses.get(key);
      responses.delete(key);
      if (cached && cached.until > Date.now()) {
        responses.set(key, cached);
        return cached.rows;
      }
      if (searching.has(key)) return searching.get(key);
      const pending = resolveSearch(text)
        .then((rows) => {
          if (rows.length && catalog.status !== 'unavailable') {
            responses.set(key, { rows, until: Date.now() + 60_000 });
            if (responses.size > 128) responses.delete(responses.keys().next().value);
          }
          return rows;
        })
        .finally(() => searching.delete(key));
      searching.set(key, pending);
      return pending;
    },
    async medicationContext(text) {
      const local = guides
        ? guides.medicationContext(text)
        : reportedMedicationContext(text);
      if (!catalog.configured)
        return withDuplicateIngredients(local.map((guide) => decorate(guide)));
      const words = await catalog.brandWords(),
        candidates = [],
        seen = new Set();
      const stop = new Set([
        'taking',
        'take',
        'took',
        'have',
        'been',
        'with',
        'from',
        'after',
        'before',
        'stomach',
        'burning',
        'pain',
        'days',
        'tablet',
        'tablets',
        'medicine',
        'medicines',
        'syrup',
        'drops',
        'capsule',
        'cold',
        'fever',
        'sleep',
        'sleeping',
        'i',
        'and',
        'the',
        'for',
        'my',
        'now',
        'new',
        'old',
        'one',
        'two',
        'some',
        'something',
        'this',
        'that',
        'was',
        'has',
        'am',
        'are',
        'feel',
        'feeling',
        'doctor',
        'treatment',
        // Everyday time words that are also brand names ("since morning" is not Morning Pill).
        'morning',
        'night',
        'evening',
        'afternoon',
        'since',
        'today',
        'yesterday',
        'daily',
        'week',
      ]);
      for (const match of text.matchAll(/[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*/g)) {
        const token = match[0],
          key = token.toLowerCase();
        if (stop.has(key) || seen.has(key) || !words.has(key)) continue;
        const before = text.slice(Math.max(0, match.index - 65), match.index),
          after = text.slice(match.index + token.length);
        if (
          !/\b(?:take|took|taking|medicine|medication|tablet|capsule|using|on)\b/i.test(
            before,
          ) &&
          !/^[A-Z]/.test(token) &&
          !/^\s*\d/.test(after)
        )
          continue;
        const strength =
          after.match(/^\s+(\d+(?:\.\d+)?(?:\s*(?:mg|mcg))?)(?=\b)/i)?.[0] ?? '';
        seen.add(key);
        candidates.push(token + strength);
        if (candidates.length === 3) break;
      }
      const resolved = (
        await Promise.all(
          candidates.map(async (reportedName) => {
            const brand = reportedName.toLowerCase().replace(/\s+/gu, ' ');
            const rows = (await catalog.search(reportedName)).filter((row) => {
              const name = row.name.trim().toLowerCase().replace(/\s+/gu, ' ');
              // Keep variants in the same brand family so conflicting salts stay ambiguous.
              return name === brand || name.startsWith(brand + ' ');
            });
            if (!rows.length) return null;
            const families = new Set(
              rows.map((row) =>
                ingredientNames(row.salt_composition).map(ingredientKey).sort().join('|'),
              ),
            );
            if (families.size > 1)
              return {
                reportedName,
                formulationUnconfirmed: true,
                guideCoverage: 'ambiguous',
                note: 'This brand family contains different ingredients. Ask for the exact ingredient/strength/form on the pack before attributing symptoms.',
              };
            const guide = await fromCatalog(rows[0]);
            if (['unavailable', 'unreviewed-label'].includes(guide.guideCoverage))
              return {
                reportedName,
                name: guide.name,
                genericName: guide.genericName,
                guideCoverage: guide.guideCoverage,
                note: 'No reviewed side-effect guide is available. Do not invent a cause or infer that this medicine is safe; ask a pharmacist to review the exact product.',
              };
            return {
              reportedName,
              name: guide.name,
              genericName: guide.genericName,
              uses: guide.uses,
              sideEffects: guide.sideEffects,
              precautions: guide.precautions,
              urgentSigns: guide.urgentSigns,
              strengthNote: guide.strengthNote,
              habitForming: guide.habitForming,
              therapeuticCategory: guide.therapeuticCategory,
              howToTake: guide.howToTake,
              sourceUrl: guide.sourceUrl,
              guideCoverage: guide.guideCoverage,
              formulationUnconfirmed:
                normalizeMedicine(reportedName) !== normalizeMedicine(rows[0].name),
            };
          }),
        )
      ).filter(Boolean);
      const combined = [
        ...resolved,
        ...local
          .map((guide) => decorate(guide))
          .filter(
            (item) =>
              !resolved.some(
                (row) =>
                  normalizeMedicine(row.reportedName) ===
                  normalizeMedicine(item.reportedName ?? item.name),
              ),
          ),
      ].slice(0, 3);
      return withDuplicateIngredients(await withLibraryFacts(combined));
    },
  };
}
let service;
export const patientMedicineSearch = () => (service ??= createPatientMedicineSearch());
export const reportedMedicationContextAsync = async (text) =>
  patientMedicineSearch().medicationContext(text);
// A visual name is an unverified candidate. Spelling suggestions require confirmation.
let attachmentGuides;
export async function attachmentMedicineSuggestions(name) {
  attachmentGuides ??= createMedicineGuides({ env: {}, sql: null, readOnly: true });
  const results = await attachmentGuides.search(name, { external: false });
  return results.didYouMean ?? [];
}
