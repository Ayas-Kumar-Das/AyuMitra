// Prepares offline patient guides and imports existing medicine CSV aliases.
// With DATABASE_URL, mirrors public guides into the separately migrated table.
import { medicineGuides, findMedicineCsvs } from '../medicines/medicine-guides.js';
import { fileURLToPath } from 'node:url';
const store = medicineGuides();
try {
  const files = findMedicineCsvs(
    fileURLToPath(new URL('../../datasets/', import.meta.url)),
  );
  let aliasesAdded = 0;
  for (const path of files) aliasesAdded += await store.importCsv(path);
  console.log(
    JSON.stringify({
      ...(await store.prewarm()),
      localMedicineCsvs: files.length,
      aliasesAdded,
    }),
  );
} finally {
  store.close();
}
