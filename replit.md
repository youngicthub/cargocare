# CarGo Care Hub

A dependable logistics website where customers can track shipments and operators can securely manage shipment updates.

## Run & Operate

- `npm run dev --workspace=@workspace/api-server` — run the API server (port 5000)
- `npm run typecheck` — full typecheck across all packages
- `npm run build` — typecheck + build all packages
- `npm run codegen --workspace=@workspace/api-spec` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `npm run push --workspace=@workspace/db` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — PostgreSQL connection string. Set this to the Neon pooled connection URL in the API host's secret/environment settings. Keep the password out of source control and rotate any credential shared in chat.

## Stack

- npm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/cargocare-hub` — customer-facing website and `/admin` operations desk
- `artifacts/api-server` — Express API for auth and shipment tracking
- `lib/db/src/schema` — PostgreSQL/Drizzle schema for admins, sessions, shipments, and tracking events
- `lib/api-spec/openapi.yaml` — source of truth for generated API contracts

## Architecture decisions

- Public tracking is read-only; shipment creation and updates require the operations session.
- Admin passwords are hashed with Node scrypt, and session tokens are stored only as SHA-256 hashes.
- Shipment changes append an event inside the same database transaction as the shipment update.
- The public demo shipment is idempotently seeded on API startup so the homepage demo always has a real trackable record.

## Product

- Public landing page with service information, FAQs, contact prompts, and shipment tracking.
- Secure operations sign-in at `/admin`.
- Admin shipment creation, searchable shipment list, route/status editing, and append-only tracking history.
- Default local admin: `admin` / `123456@admin` unless overridden with `DEFAULT_ADMIN_USERNAME` and `DEFAULT_ADMIN_PASSWORD`.

## User preferences

No additional preferences recorded.

## Gotchas

- Neon setup: set `DATABASE_URL` to the Neon pooled URL (including `sslmode=require`), then run `npm run push --workspace=@workspace/db` once to create/update tables. The API uses the standard PostgreSQL driver, so the same connection setting works locally and on the deployed API.
- The API workflow starts on its managed port. Keep the Neon password in the backend environment only; never expose it through frontend `config.js` or a `VITE_*` variable.
- Shipment photos and videos are persisted as data URLs in the Neon JSONB media column, limited to 8 files and 10 MB encoded per shipment. For high-volume/large media, move binaries to object storage and keep only URLs in Neon.
- Keep the API contract in OpenAPI and regenerate clients after contract changes.

## Pointers

- See the workspace package manifests for workspace structure, TypeScript setup, and package details
