# EPN Inner Circle

Members-only peer advisory app for Entrepreneur Power Network. Originally built in Lovable,
now a standalone app that runs on Hostinger Node.js hosting with a MySQL database.

## Stack

- TanStack Start (React 19, Vite, Tailwind), server-rendered, runs as a Node.js server
- MySQL / MariaDB through Drizzle ORM (`src/server/db/schema.ts`, migrations in `migrations/`)
- Own sign-in: scrypt password hashes, httpOnly cookie sessions, emailed reset links
- Permission rules in `src/server/permissions.ts`; admin actions in `src/server/actions.ts`

## Run locally

```sh
bun install
cp .env.example .env    # then fill in DATABASE_URL for a local MySQL database
bun run build && node --env-file=.env .output/server/index.mjs
```

Database migrations run automatically when the server starts.

## Tests

```sh
bun run test                                                            # unit tests
TEST_DATABASE_URL=mysql://user:pass@127.0.0.1:3306/epn_test bun run test:db   # database tests (empty DB)
```

## Deploy on Hostinger

Node.js web app, connected to this GitHub repository.

- Build command: `npm run build`
- Start / entry file: `.output/server/index.mjs`
- Node version: 22
- Environment variables: see `.env.example`

## Changing the database

Edit `src/server/db/schema.ts`, run `bun run db:generate`, commit the new file in `migrations/`.
