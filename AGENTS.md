<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## API docs stay current automatically

`/api-docs`, `/api/docs/catalog` and `/api/docs/postman` scan every
`src/app/api/**/route.ts` file, so a new endpoint appears as soon as the route
is saved. When adding a route:

1. Put a `/** ... */` block above each handler; it becomes the description.
2. Booking App routes are grouped automatically from their path prefix.
3. Add an optional entry to `src/lib/api-catalog.ts` only when you want a
   hand-written request/response example or a richer description.

Do not add a route without JSDoc if it belongs to a user-facing section.
