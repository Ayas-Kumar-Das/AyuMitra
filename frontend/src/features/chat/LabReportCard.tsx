// Shows measurements printed in an uploaded or pasted report for AyuTann.
// Text labels accompany each status color and remind readers to check with their doctor.
import type { LabMarker } from '../../services/api';
const labels = {
  normal: 'Normal',
  borderline: 'Borderline',
  out_of_range: 'Needs Doctor Review',
  info: 'Info',
};
const colors = {
  normal: 'bg-emerald-50 text-emerald-900',
  borderline: 'bg-amber-50 text-amber-900',
  out_of_range: 'bg-rose-50 text-rose-900',
  info: 'bg-slate-100 text-slate-800',
};
export function LabReportCard({ markers }: { markers?: LabMarker[] }) {
  if (!markers?.length) return null;
  return (
    <section
      aria-label="Lab report breakdown"
      className="my-3 max-w-[62ch] rounded-xl border border-ayu-deep/15 p-4"
    >
      <h4 className="mb-2 font-semibold">Report measurements</h4>
      <ul className="space-y-4">
        {markers.map((marker, index) => (
          <li key={index} className="border-b border-ayu-deep/10 pb-3 last:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{marker.name}</strong>
              <span className={'rounded px-2 py-1 text-xs ' + colors[marker.status]}>
                {labels[marker.status]}
              </span>
            </div>
            <p>{marker.value}</p>
            <p className="text-xs">
              Lab reference range · {marker.referenceRange || 'Not stated'}
            </p>
            <p className="mt-1 text-sm">{marker.plainMeaning}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs">
        Reference ranges vary by lab—review these results with your doctor.
      </p>
    </section>
  );
}
