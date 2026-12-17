/**
 * City Guide Legend — L key toggles.
 * Color key, roof props, skybridge types, navigation hints.
 */

interface Props {
  open: boolean;
  onClose: () => void;
}

const COLORS = [
  { swatch: '#10f98c', label: 'Free models (Eco Park)' },
  { swatch: '#22d3ee', label: 'Budget < $0.50/M (Cyan)' },
  { swatch: '#818cf8', label: 'Mid $0.50 – $2/M (Indigo)' },
  { swatch: '#facc15', label: 'Premium > $2/M (Gold)' },
];

const ROOF_PROPS = [
  { icon: '🛁', label: 'Helipad — tool calling' },
  { icon: '🔦', label: 'Searchlight — vision model' },
  { icon: '👑', label: 'Crown — reasoning model' },
  { icon: '🏗', label: 'Crane — released < 14d' },
  { icon: '⛔', label: 'Condemned — deprecated' },
];

const BRIDGES = [
  { color: '#38bdf8', label: 'Skybridge — Saeyon fallback link' },
  { color: '#fb923c', label: 'Swap laser — cheaper alternative' },
];

export default function Legend({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-4 sm:right-auto sm:w-72 z-30 bg-[#090d16]/92 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto max-h-[calc(100vh-13rem)] overflow-y-auto"
      role="dialog"
      aria-label="City guide legend"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 sticky top-0 bg-[#090d16]/95 backdrop-blur-md">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">🗺 City Guide</span>
        <button onClick={onClose} aria-label="Close legend" className="text-slate-400 hover:text-white text-sm px-1">
          ✕
        </button>
      </div>
      <div className="px-4 py-3 space-y-3.5">
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-2">Building Tiers</div>
          <ul className="space-y-1.5">
            {COLORS.map((c) => (
              <li key={c.swatch} className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-sm shrink-0 shadow-sm"
                  style={{ background: c.swatch }}
                  aria-hidden="true"
                />
                <span className="text-slate-200 text-xs">{c.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-2">Roof Hardware</div>
          <ul className="space-y-1.5">
            {ROOF_PROPS.map((p) => (
              <li key={p.icon} className="flex items-center gap-2">
                <span className="text-sm w-5 text-center shrink-0" aria-hidden="true">{p.icon}</span>
                <span className="text-slate-200 text-xs">{p.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-2">Routes & Links</div>
          <ul className="space-y-1.5">
            {BRIDGES.map((b) => (
              <li key={b.color} className="flex items-center gap-2">
                <span className="w-5 h-0.5 shrink-0" style={{ background: b.color }} aria-hidden="true" />
                <span className="text-slate-200 text-xs">{b.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1.5">Controls</div>
          <p className="text-slate-400 text-xs leading-relaxed">
            Drag to orbit · Scroll/pinch to zoom · Right-drag to pan · Tap any tower, train, or facility to inspect.
          </p>
        </section>
      </div>
    </div>
  );
}
