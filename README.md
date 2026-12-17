# Modelopolis

Zion-inspired 3D metropolis visualizing OpenRouter models, the Saeyon fleet, Cloudflare/AWS resources, and schedules as a 24h train network.

## Stack

Vite · React · TypeScript · Tailwind CSS · Three.js · Vitest · Cloudflare Pages Functions (Wrangler)

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview production build |
| `npm run test` | `vitest run` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run deploy` | Build + deploy to Cloudflare Pages |

## Secrets

Edge proxy lives under `functions/api/`. Put secrets via `wrangler pages secret put` (`SAEYON_API_TOKEN`, `CLOUDFLARE_API_TOKEN`, `AWS_*`). Never commit secrets or expose them in the client bundle.
