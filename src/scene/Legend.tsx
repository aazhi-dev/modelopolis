/**
 * City Guide Legend — L key toggles.
 * Color key, roof props, skybridge types.
 */

interface Props {
  open: boolean;
  onClose: () => void;
}

const COLORS = [
  { swatch: '#10b981', label: 'Free models (Eco Park)' },
  { swatch: '#06b6d4', label: 'Cheap < $0.50/M (Cyan)' },
  { swatch: '#6366f1', label: '$0.50 – $2/M (Indigo)' },
  { swatch: '#f59e0b', label: 'Premium > $2/M (Gold)' },
];

const ROOF_PROPS = [
  { icon: '🛁', label: 'Helipad — supports tools' },
  { icon: '🔦', label: 'Searchlight — vision model' },
  { icon: '👑', label: 'Crown — reasoning model' },
  { icon: '🏗', label: 'Crane — new < 14 days' },
  { icon: '⛔', label: 'Condemned — deprecated' },
];

const BRIDGES = [
  { color: '#06b6d4', label: 'Skybridge — Saeyon fallback chain' },
  { color: '#a855f7', label: 'Swap laser — dashed hot-swap' },
];

export default function Legend({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <div
      className="absolute bottom-16 left-4 z-30 w-60 bg-[#0B0B0B] border border-[#242424] rounded-lg shadow-2xl pointer-events-auto"
      role="dialog"
      aria-label="City guide legend"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#242424]">
        <span className="text-neutral-100 text-sm font-semibold tracking-tight flex-1">🗺 City Guide</span>
        <button onClick={onClose} aria-label="Close legend" className="text-neutral-500 hover:text-neutral-200 text-sm">
          ✕
        </button>
      </div>
      <div className="px-4 py-3 space-y-4">
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-2">Building Colors</div>
          <ul className="space-y-1.5">
            {COLORS.map((c) => (
              <li key={c.swatch} className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ background: c.swatch }}
                  aria-hidden="true"
                />
                <span className="text-neutral-300 text-xs">{c.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-2">Roof Props</div>
          <ul className="space-y-1.5">
            {ROOF_PROPS.map((p) => (
              <li key={p.icon} className="flex items-center gap-2">
                <span className="text-base w-5 text-center shrink-0" aria-hidden="true">{p.icon}</span>
                <span className="text-neutral-300 text-xs">{p.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-2">Connections</div>
          <ul className="space-y-1.5">
            {BRIDGES.map((b) => (
              <li key={b.color} className="flex items-center gap-2">
                <span className="w-5 h-0.5 shrink-0" style={{ background: b.color }} aria-hidden="true" />
                <span className="text-neutral-300 text-xs">{b.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-2">Districts</div>
          <ul className="space-y-1">
            {['D1 OpenRouter Skyline', 'D2 CF Harbor', 'D3 AWS Industrial'].map((d) => (
              <li key={d} className="text-neutral-400 text-xs">{d}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
