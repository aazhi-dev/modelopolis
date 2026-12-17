# Custom domain: city.aazhi.dev

Production (`main`) is deployed to the Cloudflare Pages project `modelopolis`.
Attach `city.aazhi.dev` to it:

1. Cloudflare dashboard → Workers & Pages → `modelopolis` → Custom domains → **Set up a custom domain** → `city.aazhi.dev`.
2. Because `aazhi.dev` is on Cloudflare DNS, Pages creates the proxied `CNAME city` → `modelopolis.pages.dev` automatically. If a conflicting `city` record exists, delete it first.
3. Wait for the status to show **Active** (TLS certificate issuance is usually under a few minutes).
4. Verify: `curl -sI https://city.aazhi.dev | head -1` → `HTTP/2 200`.

Preview deployments: every PR and `agent/**` branch push deploys to a branch alias
`https://<branch>.modelopolis.pages.dev`, and the PR-level preview URL appears in the Actions step summary.
Preview hosts never receive the custom domain.

Required GitHub repository secrets: `CLOUDFLARE_API_TOKEN` (Pages:Edit scope) and `CLOUDFLARE_ACCOUNT_ID`.
