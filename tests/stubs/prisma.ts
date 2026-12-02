/**
 * Throwing Prisma stand-in for unit tests. Importing `@/lib/prisma` must never
 * open a database connection from the suite; any code path that reaches the
 * client fails loudly so DB-backed tests cannot silently pass.
 */
export const prisma: unknown = new Proxy(
  {},
  {
    get(_target, prop) {
      throw new Error(
        `Prisma client is stubbed in unit tests (touched: ${String(prop)}). ` +
          'Mark the test as a live/integration test instead.'
      )
    },
  }
)
