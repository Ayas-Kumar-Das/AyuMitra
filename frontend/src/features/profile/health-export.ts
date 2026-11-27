// Builds downloadable copies of a browser-local profile and health summary. The profile
// dashboard uses it for export, independently of either assistant's chat requests.

/** Builds a user-reported FHIR R4 collection and paginated client-side PDF; no provider receives exports. */
import { calculateBmi, type LocalProfile } from './local-profile-store';
export function buildFhirSummary(profile: LocalProfile) {
  const patientId = profile.id,
    ref = { reference: 'urn:uuid:' + patientId };
  const resources: Record<string, unknown>[] = [
    {
      resourceType: 'Patient',
      id: patientId,
      name: [{ text: profile.name }],
      gender:
        profile.gender === 'Male'
          ? 'male'
          : profile.gender === 'Female'
            ? 'female'
            : 'unknown',
      communication: [{ language: { text: profile.language } }],
      extension: [{ url: 'urn:ayumitra:reported-age', valueInteger: profile.age }].filter(
        (x) => x.valueInteger !== null,
      ),
    },
  ];
  const bmi = calculateBmi(
    profile.heightUnit,
    profile.heightCm,
    profile.heightFt,
    profile.heightIn,
    profile.weightKg,
  );
  for (const [code, label, value, unit] of [
    [
      '8302-2',
      'Body height',
      profile.heightUnit === 'cm'
        ? profile.heightCm
        : profile.heightFt !== null && profile.heightIn !== null
          ? (profile.heightFt * 12 + profile.heightIn) * 2.54
          : null,
      'cm',
    ],
    ['29463-7', 'Body weight', profile.weightKg, 'kg'],
    ['39156-5', 'Body mass index', bmi?.bmi, 'kg/m2'],
  ] as const)
    if (value != null)
      resources.push({
        resourceType: 'Observation',
        status: 'final',
        subject: ref,
        code: { coding: [{ system: 'http://loinc.org', code, display: label }] },
        valueQuantity: { value, unit, system: 'http://unitsofmeasure.org', code: unit },
        ...(code === '39156-5' ? { interpretation: [{ text: bmi?.category }] } : {}),
      });
  for (const text of profile.ongoingMedications)
    resources.push({
      resourceType: 'MedicationStatement',
      status: 'active',
      subject: ref,
      medicationCodeableConcept: { text },
    });
  for (const text of [
    ...profile.conditions,
    ...(profile.additionalNotes ? [profile.additionalNotes] : []),
  ])
    resources.push({ resourceType: 'Condition', subject: ref, code: { text } });
  for (const text of profile.surgeries)
    resources.push({
      resourceType: 'Procedure',
      status: 'completed',
      subject: ref,
      code: { text },
    });
  for (const text of profile.allergies)
    resources.push({ resourceType: 'AllergyIntolerance', patient: ref, code: { text } });
  for (const member of profile.familyMembers)
    resources.push({
      resourceType: 'RelatedPerson',
      patient: ref,
      name: [{ text: member.name }],
      relationship: [{ text: member.relationship }],
      gender:
        member.gender === 'Male'
          ? 'male'
          : member.gender === 'Female'
            ? 'female'
            : 'unknown',
      extension: [
        {
          url: 'urn:ayumitra:user-reported-family-snapshot',
          valueString: JSON.stringify(member),
        },
      ],
    });
  for (const takeaway of profile.tannSummaries)
    resources.push({
      resourceType: 'ClinicalImpression',
      status: 'completed',
      subject: ref,
      summary: takeaway.text,
      date: takeaway.savedAt,
    });
  return {
    resourceType: 'Bundle',
    type: 'collection',
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    entry: resources.map((resource, i) => ({
      fullUrl: i === 0 ? ref.reference : 'urn:uuid:' + crypto.randomUUID(),
      resource,
    })),
  };
}
export function downloadHealthJson(profile: LocalProfile) {
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { schemaVersion: 1, profile, fhir: buildFhirSummary(profile) },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ayumitra-health-summary.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Wraps and paginates every paragraph; health notes and family entries are never silently truncated. */
export async function downloadFhirHealthPdf(profile: LocalProfile) {
  const { jsPDF } = await import('jspdf');
  await document.fonts.ready;
  const doc = new jsPDF();
  let y = 22;
  // Standard PDF fonts do not shape Indic scripts. Render only those paragraphs with
  // the browser's script-aware fonts, keeping the remaining PDF text searchable.
  const write = (text: string, size = 11) => {
    doc.setFontSize(size);
    if (/[^\u0000-\u00ff]/u.test(text)) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil((174 / 25.4) * 72 * 4);
      canvas.height = Math.ceil(size * 6 + 16);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('PDF text rendering is unavailable');
      ctx.font = `${size * 4}px system-ui`;
      ctx.fillStyle = '#17252d';
      ctx.textBaseline = 'top';
      const lines: string[] = [];
      for (const paragraph of text.split('\n')) {
        let line = '';
        for (const word of paragraph.split(/\s+/)) {
          if (ctx.measureText(word).width > canvas.width - 16) {
            if (line) {
              lines.push(line);
              line = '';
            }
            for (const { segment } of new Intl.Segmenter(undefined, {
              granularity: 'grapheme',
            }).segment(word)) {
              if (ctx.measureText(line + segment).width > canvas.width - 16) {
                lines.push(line);
                line = '';
              }
              line += segment;
            }
          } else {
            const next = line ? line + ' ' + word : word;
            if (line && ctx.measureText(next).width > canvas.width - 16) {
              lines.push(line);
              line = word;
            } else line = next;
          }
        }
        lines.push(line);
      }
      for (const line of lines) {
        if (y > 275) {
          doc.addPage();
          y = 22;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillText(line, 0, 4);
        doc.addImage(
          canvas.toDataURL('image/png'),
          'PNG',
          18,
          y - size * 0.35,
          174,
          (canvas.height / canvas.width) * 174,
        );
        y += size * 0.47 + 2;
      }
    } else
      for (const line of doc.splitTextToSize(text, 174)) {
        if (y > 275) {
          doc.addPage();
          y = 22;
        }
        doc.text(line, 18, y);
        y += size * 0.47 + 2;
      }
    y += 3;
  };
  const section = (title: string, text: string) => {
    write(title, 15);
    write(text || 'Not provided');
  };
  const bmi = calculateBmi(
    profile.heightUnit,
    profile.heightCm,
    profile.heightFt,
    profile.heightIn,
    profile.weightKg,
  );
  write('AyuMitra health summary', 22);
  section(
    'Bundle',
    'Generated: ' +
      new Date().toLocaleString() +
      '\nProfile ID: ' +
      profile.id +
      '\nHL7 FHIR R4 Patient Summary - resource-organized user-reported export. Not a validated clinical document.',
  );
  section(
    'Patient',
    `${profile.name}\nAge: ${profile.age ?? 'Not provided'} | Gender: ${profile.gender} | Language: ${profile.language}`,
  );
  section(
    'Observation - Vital Signs',
    `Height: ${profile.heightUnit === 'cm' ? (profile.heightCm ?? 'Not provided') + ' cm' : (profile.heightFt ?? '?') + ' ft ' + (profile.heightIn ?? '?') + ' in'}\nWeight: ${profile.weightKg ?? 'Not provided'} kg\nBMI: ${bmi?.bmi ?? 'Not calculated'} | ${bmi?.category ?? ''}`,
  );
  section('MedicationStatement', profile.ongoingMedications.join('\n'));
  section(
    'Condition',
    [...profile.conditions, profile.additionalNotes].filter(Boolean).join('\n'),
  );
  section('Procedure', profile.surgeries.join('\n'));
  section('AllergyIntolerance', profile.allergies.join('\n'));
  for (const member of profile.familyMembers) {
    const b = calculateBmi(
      member.heightUnit,
      member.heightCm,
      member.heightFt,
      member.heightIn,
      member.weightKg,
    );
    section(
      'RelatedPerson',
      `${member.name} - ${member.relationship}\nAge: ${member.age ?? 'Not provided'} | ${member.gender}\nHeight: ${member.heightUnit === 'cm' ? member.heightCm + ' cm' : member.heightFt + ' ft ' + member.heightIn + ' in'} | Weight: ${member.weightKg ?? '?'} kg | BMI: ${b?.bmi ?? '?'} ${b?.category ?? ''}\nMedicines: ${member.ongoingMedications.join(', ')}\nConditions: ${member.conditions.join(', ')}\nSurgeries: ${member.surgeries.join(', ')}\nAllergies: ${member.allergies.join(', ')}\nNotes: ${member.additionalNotes}`,
    );
  }
  if (!profile.familyMembers.length) section('RelatedPerson', 'None saved');
  if (profile.tannSummaries.length)
    section(
      'ClinicalImpression - user-saved takeaways',
      profile.tannSummaries.map((x) => x.savedAt + '\n' + x.text).join('\n\n'),
    );
  doc.save('ayumitra-fhir-health-summary.pdf');
}
