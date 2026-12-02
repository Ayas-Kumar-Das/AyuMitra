// Public read-only routes for generic-first medicine search, shared by the Vercel preview
// handler and the local development server so both behave the same.
//   GET /api/medicines/suggest?q=dolo     -> { results: [...], fuzzy, hint? }
//   GET /api/medicines/generic?key=...    -> { medicine }
//   GET /api/medicines/everyday           -> { groups: [...] }
import { ApiError } from './api-error.js';

export const medicineGenericPaths = [
  '/api/medicines/suggest',
  '/api/medicines/generic',
  '/api/medicines/everyday',
];

const oneParameter = (url, name, maxLength) => {
  const values = url.searchParams.getAll(name),
    value = values[0]?.trim();
  if (values.length !== 1 || !value || value.length > maxLength || /[\p{Cc}�]/u.test(value))
    throw new ApiError(
      400,
      'invalid_search',
      'Enter one medicine name of 1 to ' + maxLength + ' characters.',
    );
  return value;
};

/**
 * Answers one of the generic medicine routes. Returns the JSON body, or undefined when the
 * path is not one of these routes. Throws ApiError for bad input or a missing medicine.
 */
export async function handleMedicineGenericRoute(url, service) {
  if (!medicineGenericPaths.includes(url.pathname)) return undefined;
  if (!service.configured)
    throw new ApiError(
      503,
      'medicines_unavailable',
      'The medicine library is not connected right now.',
    );
  if (url.pathname === '/api/medicines/suggest') {
    const { results, fuzzy } = await service.suggest(oneParameter(url, 'q', 100));
    return {
      results,
      fuzzy,
      // When nothing matches, guide people to the ingredient name printed on the strip.
      ...(results.length
        ? {}
        : {
            hint: 'Try the generic (ingredient) name printed on the strip, such as Paracetamol instead of a brand name.',
          }),
    };
  }
  if (url.pathname === '/api/medicines/generic') {
    const medicine = await service.detail(oneParameter(url, 'key', 300));
    if (!medicine)
      throw new ApiError(404, 'medicine_not_found', 'This medicine is not in the library.');
    return { medicine };
  }
  return { groups: await service.everyday() };
}
