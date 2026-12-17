import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import type { CameraPreset } from './scene/cameras';
import type { OpenRouterCatalogModel } from './engine/openrouter';
import { loadFallbackCatalog } from './engine/openrouter';

const CityScene = lazy(() => import('./scene/CityScene'));
const CityHUD = lazy(() => import('./scene/CityHUD'));

function getISTMinutes(): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const ist = new Date(utcMs + 5.5 * 3_600_000);
  return ist.getHours() * 60 + ist.getMinutes();
}

export default function App() {
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [models, setModels] = useState<OpenRouterCatalogModel[]>([]);
  const [clockMinutes, setClockMinutes] = useState(getISTMinutes());

  useEffect(() => {
    const catalog = loadFallbackCatalog();
    setModels(catalog.models);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setClockMinutes(getISTMinutes()), 60_000);
    return () => clearInterval(id);
  }, []);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const map: Record<string, CameraPreset> = {
      r: 'overview', R: 'overview',
      s: 'street-fly', S: 'street-fly',
      t: 'train-cam', T: 'train-cam',
      c: 'cf-harbor', C: 'cf-harbor',
      a: 'aws-district', A: 'aws-district',
    };
    if (map[e.key]) setPreset(map[e.key]);
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <main className="relative w-full h-full bg-black overflow-hidden">
      <Suspense fallback={
        <div className="flex h-full w-full items-center justify-center text-neutral-500 text-sm">
          Loading Modelopolis…
        </div>
      }>
        {models.length > 0 && (
          <CityScene models={models} cameraPreset={preset} clockMinutes={clockMinutes} />
        )}
        <CityHUD
          preset={preset}
          onPreset={setPreset}
          buildingCount={models.length}
          cacheStatus="Demo Fallback"
        />
      </Suspense>
    </main>
  );
}
