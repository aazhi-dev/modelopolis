/**
 * City Guide Legend — read-only L key toggle explaining the V2 system-first map.
 */

interface Props {
  open: boolean;
  onClose: () => void;
}

const ZONES = [
  { swatch: '#22d3ee', label: 'Center — Saeyon Citadel (Command, Planner, Bays, Kaavalan, PR Gate)' },
  { swatch: '#a5b4fc', label: 'West — Integrations & Auto-Improve GitHub Drydocks' },
  { swatch: '#f59e0b', label: 'South — AWS Power Plant & Cloudflare Edge Harbor' },
  { swatch: '#10f98c', label: 'East — OpenRouter Provider Guilds (click to inspect hirable talent)' },
];

const CONNECTIONS = [
  { color: '#a5b4fc', label: 'Stage 1 — Schedule / Chat trigger dispatches into Planner HQ' },
  { color: '#10f98c', label: 'Stage 2 — Planner picks Role Worker Bay (Routine / Standard / Complex)' },
  { color: '#facc15', label: 'Stage 3 — Worker Bay calls its hired Model in East Provider Guild' },
  { color: '#38bdf8', label: 'Stage 4 — PRReviewer Gate merge check or ntfy Command Spire delivery' },
];

export default function Legend({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-4 sm:right-auto sm:w-80 z-30 bg-[#090d16]/94 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto max-h-[calc(100vh-13rem)] overflow-y-auto"
      role="dialog"
      aria-label="City guide legend"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 sticky top-0 bg-[#090d16]/95 backdrop-blur-md">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">🗺 System Guide</span>
        <button onClick={onClose} aria-label="Close legend" className="text-slate-400 hover:text-white text-sm px-1">
          ✕
        </button>
      </div>
      <div className="px-4 py-3 space-y-3.5">
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-2">World Zones</div>
          <ul className="space-y-2">
            {ZONES.map((z) => (
              <li key={z.swatch} className="flex items-start gap-2">
                <span className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ background: z.swatch }} />
                <span className="text-slate-200 text-xs leading-snug">{z.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-2">Leases & Transit</div>
          <ul className="space-y-2">
            {CONNECTIONS.map((c) => (
              <li key={c.color} className="flex items-start gap-2">
                <span className="w-4 h-0.5 shrink-0 mt-2" style={{ background: c.color }} />
                <span className="text-slate-200 text-xs leading-snug">{c.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1.5">Navigation</div>
          <p className="text-slate-400 text-xs leading-relaxed">
            Drag to orbit · Scroll or pinch to zoom · Click any Saeyon landmark, Schedule Train, or Provider Guild building to inspect internals and hirable models.
          </p>
        </section>
      </div>
    </div>
  );
}
