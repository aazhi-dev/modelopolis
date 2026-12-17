# CI/CD

`.github/workflows/deploy.yml` runs on pushes to `main` and `agent/**`, on pull requests, and on manual dispatch:

1. `npx tsc --noEmit`
2. `npx vitest run`
3. `npm run build`
4. `wrangler pages deploy dist --project-name=modelopolis --branch=<branch>`
   - `main` → production (`modelopolis.pages.dev`, `city.aazhi.dev`)
   - any other branch or PR → preview alias `<branch>.modelopolis.pages.dev`

Required secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

Local equivalent: `npm ci && npx tsc --noEmit && npx vitest run && npm run build && npx wrangler pages deploy dist --project-name=modelopolis`.
