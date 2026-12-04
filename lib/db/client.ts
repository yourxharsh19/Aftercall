import "server-only";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { getDatabaseEnv } from "@/lib/env";

let cachedSql: NeonQueryFunction<false, false> | undefined;

export function getDatabaseClient(): NeonQueryFunction<false, false> {
  if (!cachedSql) {
    cachedSql = neon(getDatabaseEnv().DATABASE_URL);
  }
  return cachedSql;
}
