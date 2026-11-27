// Shows the control that switches the preferred voice for either assistant. It updates the
// shared browser setting used by voice sessions and the AyuMann avatar.

/** Toggles the shared mannequin and voice preference from any call UI. */
import { Mars, Venus } from 'lucide-react';
import { setPreferredGender, usePreferredGender } from './preferred-gender';

export function VoiceGenderButton({ disabled = false }: { disabled?: boolean }) {
  const gender = usePreferredGender();
  const next = gender === 'male' ? 'female' : 'male';
  return (
    <button
      type="button"
      className="icon-button speech-round w-11 h-11 rounded-full border border-[#02456d]/15"
      disabled={disabled}
      aria-label={'Switch to ' + next + ' voice'}
      onClick={() => setPreferredGender(next)}
    >
      {gender === 'male' ? <Mars size={21} /> : <Venus size={21} />}
    </button>
  );
}
