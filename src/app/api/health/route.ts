import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/lib/clinic-db";
import { getCachedHealthStatus } from "@/server/public-cache";

export const PUBLIC_ROUTE = "health check endpoint, returns only status and timestamp";

export async function GET() {
  const health = await getCachedHealthStatus(() => checkDatabaseHealth());

  if (health.status === "healthy") {
    return NextResponse.json(health, { status: 200 });
  }

  return NextResponse.json(health, { status: 503 });
}
