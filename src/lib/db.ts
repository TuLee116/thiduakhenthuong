import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { __prisma?: PrismaClient; __prismaMockActive?: boolean };

function createMockPrisma(): PrismaClient {
  const noOpModel = new Proxy(
    {},
    {
      get(_target, method) {
        if (method === "findMany" || method === "groupBy") return async () => [];
        if (method === "findFirst" || method === "findUnique") return async () => null;
        if (method === "findUniqueOrThrow" || method === "findFirstOrThrow") {
          return async () => {
            throw new Error("[AI Studio] Database not connected");
          };
        }
        if (method === "count") return async () => 0;
        if (method === "create" || method === "update" || method === "upsert") {
          return async (args?: { data?: Record<string, unknown>; create?: Record<string, unknown> }) =>
            args?.data ?? args?.create ?? {};
        }
        if (method === "createMany" || method === "updateMany" || method === "deleteMany") {
          return async () => ({ count: 0 });
        }
        if (method === "delete") return async () => ({});
        if (method === "aggregate") return async () => ({ _count: 0, _avg: {}, _sum: {}, _min: {}, _max: {} });
        return async () => null;
      },
    },
  );

  const client = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "$connect" || prop === "$disconnect") return async () => {};
        if (prop === "$queryRaw" || prop === "$queryRawUnsafe") return async () => [];
        if (prop === "$executeRaw" || prop === "$executeRawUnsafe") return async () => 0;
        if (prop === "$transaction") {
          return async (fnOrOps: unknown) => {
            if (typeof fnOrOps === "function") return fnOrOps(client);
            if (Array.isArray(fnOrOps)) return Promise.all(fnOrOps);
            return [];
          };
        }
        if (typeof prop === "string" && prop.startsWith("$")) return async () => null;
        return noOpModel;
      },
    },
  );

  return client as unknown as PrismaClient;
}

function isDbConnectionError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: string; message?: string };
  if (e.name === "PrismaClientInitializationError" || e.name === "PrismaClientRustPanicError") return true;
  if (typeof e.code === "string" && /^P10\d\d$/.test(e.code)) return true;
  if (typeof e.message === "string" && /Can't reach database server|Environment variable not found|Error validating datasource|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|getaddrinfo/i.test(e.message)) {
    return true;
  }
  return false;
}

function createResilientPrisma(): PrismaClient {
  const mock = createMockPrisma();
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.warn("[AI Studio] Database not connected — using mock");
    g.__prismaMockActive = true;
    return mock;
  }

  let real: PrismaClient;
  try {
    real = new PrismaClient({ log: process.env.PRISMA_LOG === "1" ? ["query"] : [] });
  } catch {
    console.warn("[AI Studio] Database not connected — using mock");
    g.__prismaMockActive = true;
    return mock;
  }

  const activateMock = () => {
    if (!g.__prismaMockActive) {
      g.__prismaMockActive = true;
      console.warn("[AI Studio] Database unreachable — falling back to mock");
      real.$disconnect().catch(() => {});
    }
  };

  const wrapFn = <T extends (...args: unknown[]) => unknown>(realFn: T, mockFn: T, thisArg: unknown) => {
    return (...args: unknown[]) => {
      if (g.__prismaMockActive) return mockFn(...args);
      try {
        const res = realFn.apply(thisArg, args);
        if (res && typeof (res as Promise<unknown>).catch === "function") {
          return (res as Promise<unknown>).catch((err) => {
            if (isDbConnectionError(err)) {
              activateMock();
              return mockFn(...args);
            }
            throw err;
          });
        }
        return res;
      } catch (err) {
        if (isDbConnectionError(err)) {
          activateMock();
          return mockFn(...args);
        }
        throw err;
      }
    };
  };

  return new Proxy(real, {
    get(target, prop, receiver) {
      if (g.__prismaMockActive) {
        return Reflect.get(mock as object, prop);
      }
      const val = Reflect.get(target, prop, receiver);
      const mockVal = Reflect.get(mock as object, prop);
      if (typeof val === "function") {
        if (prop === "$transaction") {
          return (fnOrOps: unknown, ...rest: unknown[]) => {
            if (g.__prismaMockActive) return (mockVal as (...a: unknown[]) => unknown)(fnOrOps, ...rest);
            return (val as (...a: unknown[]) => Promise<unknown>)
              .call(target, fnOrOps, ...rest)
              .catch((err) => {
                if (isDbConnectionError(err)) {
                  activateMock();
                  return (mockVal as (...a: unknown[]) => unknown)(fnOrOps, ...rest);
                }
                throw err;
              });
          };
        }
        return wrapFn(val as (...a: unknown[]) => unknown, mockVal as (...a: unknown[]) => unknown, target);
      }
      if (val && typeof val === "object") {
        return new Proxy(val, {
          get(mTarget, mProp, mReceiver) {
            const mFn = Reflect.get(mTarget, mProp, mReceiver);
            const mockMFn = Reflect.get(mockVal as object, mProp);
            if (typeof mFn === "function") {
              return wrapFn(mFn as (...a: unknown[]) => unknown, mockMFn as (...a: unknown[]) => unknown, mTarget);
            }
            return mFn;
          },
        });
      }
      return val;
    },
  });
}

export const prisma: PrismaClient = g.__prisma ?? createResilientPrisma();

if (process.env.NODE_ENV !== "production") g.__prisma = prisma;

export type Tx = Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;
