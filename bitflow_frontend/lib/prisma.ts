import { PrismaClient } from "@prisma/client";
import { clearPublic } from "@/lib/public-cache";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const WRITES = /^(create|update|upsert|delete)/;

/** Every write also clears the public pages kept in the cache (lib/public-cache.ts), here so that no route can forget to. */
function connect(): PrismaClient {
  const client = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const result = await query(args);
          if (WRITES.test(operation)) clearPublic(model);
          return result;
        },
      },
    },
  }) as unknown as PrismaClient;   // same methods, same types
}

export const prisma = globalForPrisma.prisma ?? connect();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
