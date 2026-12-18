/**
 * Rate Limiting Library
 *
 * Provides application-level rate limiting with PostgreSQL-backed persistence
 * for production/multi-instance deployments and automatic in-memory fallback
 * for tests, local development, or database unavailability.
 *
 * Configure via `RATE_LIMIT_STORE`:
 * - "postgres": force PostgreSQL store (requires DATABASE_URL)
 * - "memory": force in-memory store
 * - unset (default): "postgres" in production when DATABASE_URL is set, else "memory"
 *
 * SECURITY: This module protects against:
 * - Brute-force login attacks
 * - API abuse
 * - Credential stuffing
 * - Resource exhaustion
 */

import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";
import { prisma } from "@/lib/prisma";

// =============================================================================
// CONFIGURATION
// =============================================================================

/**
 * Rate limiter configurations for different endpoints.
 * Adjust these values based on expected usage patterns.
 */
const RATE_LIMIT_CONFIG = {
  // Login: 5 attempts per 15 minutes per IP+email combination
  login: {
    points: 5,
    duration: 15 * 60, // 15 minutes
    blockDuration: 15 * 60, // Block for 15 minutes after exhaustion
  },

  // Login by IP only: 20 attempts per 15 minutes (catches distributed attacks)
  loginByIp: {
    points: 20,
    duration: 15 * 60,
    blockDuration: 15 * 60,
  },

  // Password reset requests: 3 per hour per email
  passwordReset: {
    points: 3,
    duration: 60 * 60, // 1 hour
    blockDuration: 60 * 60,
  },

  // Invitation resends: 3 per hour per email
  invitation: {
    points: 3,
    duration: 60 * 60,
    blockDuration: 60 * 60,
  },

  // API requests: 100 per minute per user
  api: {
    points: 100,
    duration: 60,
    blockDuration: 60,
  },

  // Search requests: 30 per minute per user
  search: {
    points: 30,
    duration: 60,
    blockDuration: 60,
  },

  // Global fallback: 1000 requests per minute per IP
  global: {
    points: 1000,
    duration: 60,
    blockDuration: 0, // No block, just rate limit
  },
} as const;

type LimiterConfig = {
  keyPrefix: string;
  points: number;
  duration: number;
  blockDuration: number;
};

export type RateLimitBackend = "postgres" | "memory";

// =============================================================================
// POSTGRESQL PERSISTENT STORE (WITH AUTOMATIC MEMORY FALLBACK)
// =============================================================================

let pgTableReadyPromise: Promise<boolean> | null = null;
let pgWriteCounter = 0;

/**
 * Determine which rate-limit storage backend should be used.
 */
export function getRateLimitBackend(): RateLimitBackend {
  const configured = process.env.RATE_LIMIT_STORE?.toLowerCase();
  if (configured === "memory") return "memory";
  if (configured === "postgres") {
    return process.env.DATABASE_URL ? "postgres" : "memory";
  }

  // Default: use PostgreSQL in production when DATABASE_URL is available
  if (
    process.env.NODE_ENV === "production" &&
    !process.env.VITEST &&
    Boolean(process.env.DATABASE_URL)
  ) {
    return "postgres";
  }
  return "memory";
}

async function ensurePostgresRateLimitTable(): Promise<boolean> {
  if (!pgTableReadyPromise) {
    pgTableReadyPromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "_recytrack_rate_limits" (
            "key" TEXT PRIMARY KEY,
            "points" INTEGER NOT NULL DEFAULT 0,
            "expire_at" TIMESTAMPTZ NOT NULL
          )
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "_recytrack_rate_limits_expire_at_idx"
          ON "_recytrack_rate_limits" ("expire_at")
        `);
        return true;
      } catch (error) {
        console.error("Failed to initialize PostgreSQL rate limit table; falling back to memory:", error);
        pgTableReadyPromise = null;
        return false;
      }
    })();
  }
  return pgTableReadyPromise;
}

class HybridRateLimiter {
  private readonly config: LimiterConfig;
  private readonly memory: RateLimiterMemory;

  constructor(config: LimiterConfig) {
    this.config = config;
    this.memory = new RateLimiterMemory({
      keyPrefix: config.keyPrefix,
      points: config.points,
      duration: config.duration,
      blockDuration: config.blockDuration,
    });
  }

  private fullKey(key: string): string {
    return `${this.config.keyPrefix}:${key}`;
  }

  async consume(key: string): Promise<RateLimitResult> {
    if (getRateLimitBackend() === "postgres") {
      const pgResult = await this.consumePostgres(key);
      if (pgResult) return pgResult;
    }

    try {
      const res = await this.memory.consume(key);
      return toResult(res, this.config);
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        return toRejection(error, this.config);
      }
      throw error;
    }
  }

  async get(key: string): Promise<{ consumedPoints: number; msBeforeNext: number } | null> {
    if (getRateLimitBackend() === "postgres") {
      try {
        const ready = await ensurePostgresRateLimitTable();
        if (ready) {
          const rows = await prisma.$queryRawUnsafe<
            Array<{ points: number; expire_at: Date }>
          >(
            `SELECT "points", "expire_at"
             FROM "_recytrack_rate_limits"
             WHERE "key" = $1 AND "expire_at" > NOW()`,
            this.fullKey(key)
          );
          const row = rows[0];
          if (!row) return null;
          return {
            consumedPoints: Number(row.points),
            msBeforeNext: Math.max(0, new Date(row.expire_at).getTime() - Date.now()),
          };
        }
      } catch (error) {
        console.error("PostgreSQL rate limit get failed; falling back to memory:", error);
      }
    }

    const res = await this.memory.get(key);
    if (!res) return null;
    return {
      consumedPoints: res.consumedPoints,
      msBeforeNext: res.msBeforeNext,
    };
  }

  async delete(key: string): Promise<void> {
    if (getRateLimitBackend() === "postgres") {
      try {
        const ready = await ensurePostgresRateLimitTable();
        if (ready) {
          await prisma.$executeRawUnsafe(
            `DELETE FROM "_recytrack_rate_limits" WHERE "key" = $1`,
            this.fullKey(key)
          );
        }
      } catch (error) {
        console.error("PostgreSQL rate limit delete failed:", error);
      }
    }
    await this.memory.delete(key);
  }

  private async consumePostgres(key: string): Promise<RateLimitResult | null> {
    try {
      const ready = await ensurePostgresRateLimitTable();
      if (!ready) return null;

      const now = Date.now();
      const windowExpireAt = new Date(now + this.config.duration * 1000);
      const blockExpireAt = new Date(
        now + (this.config.blockDuration || this.config.duration) * 1000
      );

      const rows = await prisma.$queryRawUnsafe<
        Array<{ points: number; expire_at: Date }>
      >(
        `INSERT INTO "_recytrack_rate_limits" ("key", "points", "expire_at")
         VALUES ($1, 1, $2)
         ON CONFLICT ("key") DO UPDATE
         SET
           "points" = CASE
             WHEN "_recytrack_rate_limits"."expire_at" <= NOW() THEN 1
             ELSE "_recytrack_rate_limits"."points" + 1
           END,
           "expire_at" = CASE
             WHEN "_recytrack_rate_limits"."expire_at" <= NOW() THEN $2
             WHEN "_recytrack_rate_limits"."points" + 1 > $3 AND $4 > 0
               THEN GREATEST("_recytrack_rate_limits"."expire_at", $5)
             ELSE "_recytrack_rate_limits"."expire_at"
           END
         RETURNING "points", "expire_at"`,
        this.fullKey(key),
        windowExpireAt,
        this.config.points,
        this.config.blockDuration,
        blockExpireAt
      );

      // Opportunistically prune expired buckets every 100 writes
      pgWriteCounter += 1;
      if (pgWriteCounter % 100 === 0) {
        prisma
          .$executeRawUnsafe(
            `DELETE FROM "_recytrack_rate_limits" WHERE "expire_at" <= NOW()`
          )
          .catch(() => {});
      }

      const row = rows[0];
      if (!row) return null;

      const consumed = Number(row.points);
      const msBeforeNext = Math.max(0, new Date(row.expire_at).getTime() - Date.now());

      if (consumed > this.config.points) {
        return {
          success: false,
          limit: this.config.points,
          remaining: 0,
          resetMs: msBeforeNext,
          retryAfterSeconds: Math.max(1, Math.ceil(msBeforeNext / 1000)),
        };
      }

      return {
        success: true,
        limit: this.config.points,
        remaining: Math.max(0, this.config.points - consumed),
        resetMs: msBeforeNext,
      };
    } catch (error) {
      console.error("PostgreSQL rate limit consume failed; falling back to memory:", error);
      return null;
    }
  }
}

// =============================================================================
// RATE LIMITER INSTANCES
// =============================================================================

const loginLimiter = new HybridRateLimiter({
  keyPrefix: "login",
  ...RATE_LIMIT_CONFIG.login,
});

const loginByIpLimiter = new HybridRateLimiter({
  keyPrefix: "login_ip",
  ...RATE_LIMIT_CONFIG.loginByIp,
});

const passwordResetLimiter = new HybridRateLimiter({
  keyPrefix: "pwd_reset",
  ...RATE_LIMIT_CONFIG.passwordReset,
});

const invitationLimiter = new HybridRateLimiter({
  keyPrefix: "invitation",
  ...RATE_LIMIT_CONFIG.invitation,
});

const apiLimiter = new HybridRateLimiter({
  keyPrefix: "api",
  ...RATE_LIMIT_CONFIG.api,
});

const searchLimiter = new HybridRateLimiter({
  keyPrefix: "search",
  ...RATE_LIMIT_CONFIG.search,
});

const globalLimiter = new HybridRateLimiter({
  keyPrefix: "global",
  ...RATE_LIMIT_CONFIG.global,
});

// =============================================================================
// RESULT TYPES
// =============================================================================

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
  retryAfterSeconds?: number;
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

function normalizeIp(ip: string | null): string {
  if (!ip) return "unknown";
  if (ip === "::1") return "127.0.0.1";
  if (ip.startsWith("::ffff:")) return ip.slice(7);
  return ip;
}

function toResult(
  res: RateLimiterRes,
  config: { points: number }
): RateLimitResult {
  return {
    success: true,
    limit: config.points,
    remaining: Math.max(0, res.remainingPoints),
    resetMs: res.msBeforeNext,
  };
}

function toRejection(
  res: RateLimiterRes,
  config: { points: number }
): RateLimitResult {
  return {
    success: false,
    limit: config.points,
    remaining: 0,
    resetMs: res.msBeforeNext,
    retryAfterSeconds: Math.ceil(res.msBeforeNext / 1000),
  };
}

// =============================================================================
// PUBLIC API
// =============================================================================

export async function checkLoginRateLimit(
  email: string,
  ip: string | null
): Promise<RateLimitResult> {
  const normalizedEmail = normalizeEmail(email);
  const normalizedIp = normalizeIp(ip);
  const key = `${normalizedIp}:${normalizedEmail}`;

  try {
    const ipResult = await loginByIpLimiter.consume(normalizedIp);
    if (!ipResult.success) {
      return {
        ...ipResult,
        limit: RATE_LIMIT_CONFIG.login.points,
      };
    }

    return await loginLimiter.consume(key);
  } catch (error) {
    console.error("Rate limit check failed:", error);
    return {
      success: true,
      limit: RATE_LIMIT_CONFIG.login.points,
      remaining: 1,
      resetMs: 0,
    };
  }
}

export async function resetLoginRateLimit(
  email: string,
  ip: string | null
): Promise<void> {
  const normalizedEmail = normalizeEmail(email);
  const normalizedIp = normalizeIp(ip);
  const key = `${normalizedIp}:${normalizedEmail}`;

  try {
    await loginLimiter.delete(key);
  } catch (error) {
    console.error("Failed to reset login rate limit:", error);
  }
}

export async function getLoginAttemptsRemaining(
  email: string,
  ip: string | null
): Promise<number | null> {
  const normalizedEmail = normalizeEmail(email);
  const normalizedIp = normalizeIp(ip);
  const key = `${normalizedIp}:${normalizedEmail}`;

  try {
    const result = await loginLimiter.get(key);
    if (!result) return RATE_LIMIT_CONFIG.login.points;
    return Math.max(0, RATE_LIMIT_CONFIG.login.points - result.consumedPoints);
  } catch (error) {
    console.error("Failed to get login attempts:", error);
    return null;
  }
}

export async function checkPasswordResetRateLimit(
  email: string
): Promise<RateLimitResult> {
  const normalizedEmail = normalizeEmail(email);

  try {
    return await passwordResetLimiter.consume(normalizedEmail);
  } catch (error) {
    console.error("Password reset rate limit check failed:", error);
    return {
      success: true,
      limit: RATE_LIMIT_CONFIG.passwordReset.points,
      remaining: 1,
      resetMs: 0,
    };
  }
}

export async function checkInvitationRateLimit(
  email: string
): Promise<RateLimitResult> {
  const normalizedEmail = normalizeEmail(email);

  try {
    return await invitationLimiter.consume(normalizedEmail);
  } catch (error) {
    console.error("Invitation rate limit check failed:", error);
    return {
      success: true,
      limit: RATE_LIMIT_CONFIG.invitation.points,
      remaining: 1,
      resetMs: 0,
    };
  }
}

export async function checkApiRateLimit(
  userId: string
): Promise<RateLimitResult> {
  try {
    return await apiLimiter.consume(userId);
  } catch (error) {
    console.error("API rate limit check failed:", error);
    return {
      success: true,
      limit: RATE_LIMIT_CONFIG.api.points,
      remaining: 1,
      resetMs: 0,
    };
  }
}

export async function checkSearchRateLimit(
  userId: string
): Promise<RateLimitResult> {
  try {
    return await searchLimiter.consume(userId);
  } catch (error) {
    console.error("Search rate limit check failed:", error);
    return {
      success: true,
      limit: RATE_LIMIT_CONFIG.search.points,
      remaining: 1,
      resetMs: 0,
    };
  }
}

export async function checkGlobalRateLimit(
  ip: string | null
): Promise<RateLimitResult> {
  const normalizedIp = normalizeIp(ip);

  try {
    return await globalLimiter.consume(normalizedIp);
  } catch (error) {
    console.error("Global rate limit check failed:", error);
    return {
      success: true,
      limit: RATE_LIMIT_CONFIG.global.points,
      remaining: 1,
      resetMs: 0,
    };
  }
}

export function getRateLimitHeaders(
  result: RateLimitResult
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(Date.now() / 1000 + result.resetMs / 1000)),
  };

  if (result.retryAfterSeconds) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }

  return headers;
}

export { RATE_LIMIT_CONFIG };
