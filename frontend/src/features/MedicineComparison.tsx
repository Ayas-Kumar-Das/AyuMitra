// Compares confirmed ingredient names from selected medicine guides, without recommending combinations.
// The Medicines page keeps up to three selections while users search for another product.
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {X} from 'lucide-react';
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
  const reduced=useReducedMotion();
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
        <AnimatePresence initial={false}>
        {medicines.map((medicine) => (
          <motion.article key={medicine.id} initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={reduced?undefined:{opacity:0,y:-4}} transition={{duration:reduced?0:.2,ease:'easeOut'}}>
            <h3>{medicine.name}</h3>
            {medicine.genericName.trim().toLowerCase()!==medicine.name.trim().toLowerCase()&&<p>{medicine.genericName}</p>}
            {medicine.habitForming && (
              <p className="medicine-habit-warning">
                Can become addictive — take only as prescribed. Do not stop suddenly.
              </p>
            )}
            <p>{medicine.precautions}</p>
            <button
              type="button"
              className="medicine-comparison-remove"
              onClick={() => onRemove(medicine.id)}
              aria-label={`Remove ${medicine.name} from comparison`}
            >
              <X size={15}/>
            </button>
          </motion.article>
        ))}
        </AnimatePresence>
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
