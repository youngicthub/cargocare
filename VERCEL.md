# Deploying to Vercel

This repository deploys the `cargocare-hub` Vite app as static files and runs
the existing Express API as a Vercel Node function at `/api/*`. Shipment data
must live in PostgreSQL because Vercel functions do not share local disk or
process memory.

## Prepare the database

Create a hosted PostgreSQL database (for example, Neon) and set `DATABASE_URL`
to its connection string. From this repository, apply the Drizzle schema once:

```sh
npm install
DATABASE_URL='postgresql://…' npm run push --workspace=@workspace/db
```

## Configure Vercel

Import the repository into Vercel with the repository root as the project root.
`vercel.json` supplies the frontend build command and output directory. Add
these environment variables in Vercel for Production and Preview as needed:

- `DATABASE_URL`: hosted PostgreSQL connection string
- `DEFAULT_ADMIN_USERNAME`: operations login username
- `DEFAULT_ADMIN_PASSWORD`: a strong operations login password

The admin account is created on the first login request. The demo tracking
record `CCH-284731` is created on its first tracking request. `/api/*` stays on
the same Vercel origin, so no separate API URL or CORS origin is needed.

The tracking screen polls the database-backed API every 15 seconds while it is
open. Admin shipment updates create timeline events, and the next poll returns
those updates. Browser tab focus triggers an immediate refresh through React
Query's default focus behavior.
