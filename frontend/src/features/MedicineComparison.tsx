// Compares confirmed ingredient names from selected medicine guides, without recommending combinations.
// The Medicines page keeps up to three selections while users search for another product.
import type { Medicine } from '../services/api';
const ingredients = (medicine: Medicine) =>
  (medicine.activeIngredients ?? medicine.genericName.split('+'))
    .map((name) =>
      name
        .replace(/\([^)]*\)/g, '')
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
export function MedicineComparison({
  medicines,
  onRemove,
}: {
  medicines: Medicine[];
  onRemove: (id: Medicine['id']) => void;
}) {
  const shared = medicines.flatMap((left, index) =>
    medicines.slice(index + 1).flatMap((right) => {
      const salts = ingredients(left).filter((name) => ingredients(right).includes(name));
      return salts.length
        ? [
            `Both ${left.name} and ${right.name} contain ${salts.join(', ')} — taking both can accidentally double your dose.`,
          ]
        : [];
    }),
  );
  return (
    <section className="medicine-comparison" aria-label="Check medicines together">
      <h2>Check medicines together</h2>
      <p>
        Search above and add up to three medicines. This checks shared ingredients, not
        whether a combination is safe.
      </p>
      <div className="medicine-comparison-items">
        {medicines.map((medicine) => (
          <article key={medicine.id}>
            <h3>{medicine.name}</h3>
            <p>{medicine.genericName}</p>
            {medicine.habitForming && (
              <p className="medicine-habit-warning">
                Can become addictive — take only as prescribed. Do not stop suddenly.
              </p>
            )}
            <p>{medicine.precautions}</p>
            <button
              type="button"
              className="secondary"
              onClick={() => onRemove(medicine.id)}
              aria-label={`Remove ${medicine.name} from comparison`}
            >
              Remove
            </button>
          </article>
        ))}
      </div>
      <div role="status">
        {shared.map((note) => (
          <p key={note} className="medicine-habit-warning">
            {note}
          </p>
        ))}
      </div>
      <p>
        {medicines.length > 1 && !shared.length
          ? 'No shared ingredient names found in these guides. '
          : ''}
        A pharmacist should check interactions, exact strength and suitability before you
        combine or switch medicines.
      </p>
    </section>
  );
}
