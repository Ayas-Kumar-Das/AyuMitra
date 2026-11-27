// Preserves the search route while returning only patient-guide fields.
import { medicineGuides, findMedicineCsvs } from '../medicines/medicine-guides.js';
import { fileURLToPath } from 'node:url';
import { patientMedicineSearch } from '../medicines/patient-medicine-search.js';
let prepared;
export async function searchMedicines(prefix) {
  const store = medicineGuides();
  prepared ??= (async () => {
    for (const path of findMedicineCsvs(
      fileURLToPath(new URL('../../datasets/', import.meta.url)),
    ))
      await store.importCsv(path);
    // Mirror public guides in the background; offline lookups never wait on Neon.
    void store.prewarm();
  })();
  await prepared;
  return patientMedicineSearch().search(prefix);
}
