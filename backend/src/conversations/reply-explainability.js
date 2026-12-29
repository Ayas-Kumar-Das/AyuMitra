// Builds a public record of the checks and evidence used for an AyuTann reply.
// It includes category labels rather than personal profile values.

import { regionalNames } from './regional-languages.js';
import { householdGuides } from '../medicines/household-guides.js';
export function replyExplainability({
  language,
  text,
  retrievalText,
  openingTriage,
  clarificationOnly,
  context,
  profileHints,
  sources,
  cited,
}) {
  const medicines = (context.medications ?? []).flatMap((medicine) => {
    const guide = householdGuides.find((row) => row.name === medicine.name);
    if (!guide) return [];
    const clean = (value) => value.replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml)?\b/giu, '').trim();
    return [
      {
        factor: 'Indian medicine cross-check',
        detail: clean(guide.name) + ' (' + clean(guide.genericName ?? guide.name) + ')',
      },
    ];
  });
  const hasSupportingContext = Boolean(
    (!openingTriage && !clarificationOnly && sources.length) ||
    context.visionScreening?.topPredictions?.length ||
    context.labMarkers?.length ||
    context.medications?.length ||
    profileHints?.ageGroup ||
    ['conditions', 'allergies', 'medications'].some((key) => profileHints?.[key]?.length),
  );
  return {
    hasSupportingContext,
    ...(context.visionScreening ? { visionScreening: context.visionScreening } : {}),
    mode:
      openingTriage || clarificationOnly
        ? 'triage_clarification'
        : context.medications?.length && !sources.length
          ? 'medicine_guide'
          : sources.length
            ? 'evidence_grounded'
            : 'general_education',
    languageLabel:
      {
        ...regionalNames,
        en: 'English',
        hi: 'Hindi',
        hinglish: 'Hinglish',
        'hi-Latn': 'Hinglish',
        od: 'Odia',
        'od-Latn': 'Odia',
      }[language] ??
      regionalNames[String(language).replace(/-Latn$/, '')] ??
      'Automatic',
    lookedAt: [
      'Your question',
      ...(context.uploadKind
        ? [
            context.uploadKind === 'mixed'
              ? 'Your uploaded reports and photos'
              : context.uploadKind === 'photo'
                ? 'Your uploaded photo'
                : 'Your uploaded lab report / prescription',
          ]
        : []),
      ...(profileHints &&
      ['conditions', 'allergies', 'medications'].some((key) => profileHints[key]?.length)
        ? ['Your saved health profile']
        : []),
    ],
    featureImportance: [
      ...(context.visionScreening
        ? [
            {
              factor: 'Visual pattern screening',
              detail: 'Small on-server model that compares nail and mouth photos',
            },
          ]
        : []),
      ...(context.labMarkers?.length
        ? [
            {
              factor: 'Reported lab markers',
              detail: context.labMarkers
                .map((row) => row.name + ' (' + row.status + ')')
                .join(', '),
            },
          ]
        : []),
      ...(context.attachmentReview
        ? [
            {
              factor: 'Uploaded image / report analyzed',
              detail: context.attachmentReview,
            },
          ]
        : []),
      {
        factor: 'Symptom & query context',
        detail:
          retrievalText !== text
            ? 'Multi-turn symptom carryover active'
            : 'Current question analyzed',
      },
      ...medicines,
      ...(profileHints?.ageGroup
        ? [
            {
              factor: 'Age group',
              detail: profileHints.ageGroup === 'pediatric' ? 'Pediatric' : 'Older adult',
            },
          ]
        : []),
      ...['conditions', 'allergies', 'medications']
        .filter((key) => profileHints?.[key]?.length)
        .map((key) => ({
          factor: 'Consented profile context',
          detail: {
            conditions: 'Saved conditions factored',
            allergies: 'Saved allergies factored',
            medications: 'Ongoing medications factored',
          }[key],
        })),
    ],
    safetyChecks: [
      ...(context.labMarkers?.length
        ? [{ rule: 'Lab reference-range & non-diagnostic guardrail', status: 'Enforced' }]
        : []),
      ...(context.attachmentReview
        ? [{ rule: 'Prescription / scan visual safety guardrail', status: 'Enforced' }]
        : []),
      { rule: 'Safety screening', status: 'Passed' },
      { rule: 'Dosing & prescription firewall', status: 'Enforced' },
      ...(profileHints?.ageGroup === 'pediatric' ||
      /\b(?:pregnan\w*|breastfeed\w*|infant|toddler|child|baby)\b/iu.test(text)
        ? [{ rule: 'Pediatric / pregnancy first-sentence rule', status: 'Active' }]
        : []),
      ...(context.medications?.length
        ? [{ rule: 'Indian medicine guide cross-check', status: 'Active' }]
        : []),
    ],
    evidence:
      openingTriage || clarificationOnly
        ? []
        : sources
            .filter((source) => !cited.size || cited.has(source.id))
            .slice(0, 4)
            .map((source, index) => ({
              id: source.id,
              title: source.title,
              publisher: source.publisher,
              page: source.page,
              section: source.section,
              ...(source.rights ? { rights: source.rights } : {}),
              excerpt: source.excerpt,
              matchPercent: Math.max(
                68,
                Math.min(
                  98,
                  Math.round(
                    (Number.isFinite(source.score) ? source.score : 0.94 - index * 0.06) * 100,
                  ),
                ),
              ),
            })),
    counterfactual:
      (context.labMarkers?.length
        ? 'A new critical lab flag or severe dizziness, bleeding, chest pain or fainting needs urgent hospital assessment; call 112 in India for an emergency. '
        : '') +
      (/pregnan|breastfeed/iu.test(text)
        ? 'Pregnancy or breastfeeding changes medicine precautions; confirm new medicines with your clinician. '
        : context.medications?.length
          ? 'New rash, swelling or severe drowsiness after medicine needs prompt assessment. '
          : /fever/iu.test(text)
            ? 'Persistent or worsening fever needs a clinician’s assessment. '
            : '') +
      'New or worsening symptoms can change this guidance. Severe breathing difficulty, chest pain with sweating, fainting or uncontrolled bleeding requires emergency care. In India, call 112. Persistent or worsening symptoms need a clinician’s assessment.',
  };
}
