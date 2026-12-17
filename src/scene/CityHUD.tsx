/**
 * Minimal Titanium HUD overlay — camera presets + status badge.
 */
import type { CameraPreset } from './cameras';

interface CityHUDProps {
  preset: CameraPreset;
  onPreset: (p: CameraPreset) => void;
  buildingCount: number;
  cacheStatus: string;
}

const PRESETS: { id: CameraPreset; label: string; key: string }[] = [
  { id: 'overview', label: 'Overview', key: 'R' },
  { id: 'street-fly', label: 'Street', key: 'S' },
  { id: 'train-cam', label: 'Train Cam', key: 'T' },
  { id: 'cf-harbor', label: 'CF Harbor', key: 'C' },
  { id: 'aws-district', label: 'AWS', key: 'A' },
];

export default function CityHUD({ preset, onPreset, buildingCount, cacheStatus }: CityHUDProps) {
  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-4 py-2 bg-black/70 border-b border-neutral-800 pointer-events-auto">
        <span className="text-neutral-100 font-semibold tracking-tight text-sm">Modelopolis</span>
        <span className="ml-2 text-neutral-500 text-xs font-mono tabular-nums">{buildingCount} buildings</span>
        <span className="ml-auto text-neutral-500 text-xs">{cacheStatus}</span>
      </div>

      {/* Camera preset buttons — bottom bar */}
      <div className="mt-auto flex justify-center gap-2 pb-4 pointer-events-auto">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onPreset(p.id)}
            className={[
              'px-3 py-1.5 rounded text-xs font-mono border transition-colors',
              preset === p.id
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-black/60 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200',
            ].join(' ')}
          >
            [{p.key}] {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
