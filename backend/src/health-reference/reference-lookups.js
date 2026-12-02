// Connects the signed-in API to medicine and ICD-11 lookup and declares the status of other
// integrations.

import { searchMedicines } from './medicine-search.js';
import { searchIcd11 } from './icd11-search.js';

// Future retrieval implementations must return reviewed excerpts with actual source locations.
export const references = {
  medicines: searchMedicines,
  icd11: searchIcd11,
  async clinical() {
    return { status: 'not_implemented', excerpts: [] };
  },
};

export const integrations = {
  reports: {
    status: 'not_implemented',
    types: ['application/pdf', 'image/jpeg', 'image/png'],
    maxBytes: 5 * 1024 * 1024,
  },
  assessments: { status: 'disabled' },
  voice: {
    status: 'not_implemented',
    contract: 'synthesize({ text, language, voice, signal })',
  },
};
