import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { getAccounts } from "@/lib/clinic-db";
import { provisionDoctorAccount } from "@/server/clinic-db/catalog";
import { findAccountByUserId } from "@/server/clinic-db/shared";
import { requireRole, HttpError } from "@/lib/authz";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";
import { auth } from "@/lib/auth";
import { createAccountSchema, paginationQuerySchema } from "@/lib/clinic-schemas";
import { toAccountDTO } from "@/lib/clinic-mappers";
import { getCairoTodayIso } from "@/lib/clinic-time";
import { invalidateClinicCatalogCache } from "@/server/public-cache";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["admin"]);
    const searchParams = getSearchParams(request);
    const { limit, cursor } = paginationQuerySchema.parse({
      limit: searchParams.get("limit") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
    });
    const { accounts, nextCursor, hasMore } = await getAccounts({ limit, cursor });
    return NextResponse.json({
      accounts: accounts.map(toAccountDTO),
      nextCursor,
      hasMore,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole(request, ["admin"]);
    const body = await readJsonBody(request);
    const parsed = createAccountSchema.parse(body);

    let password = parsed.password;
    let temporaryPassword: string | undefined;
    if (!password) {
      if (process.env.NODE_ENV === "production") {
        password = crypto.randomBytes(18).toString("base64url");
        temporaryPassword = password;
      } else {
        const configuredSeedPassword = process.env.SEED_DEMO_PASSWORD?.trim();
        if (!configuredSeedPassword) {
          throw new Error(
            "SEED_DEMO_PASSWORD must be configured in non-production environments when creating an account without a password."
          );
        }
        password = configuredSeedPassword;
      }
    }

    const res = await auth.api
      .createUser({
        body: {
          name: parsed.name,
          email: parsed.email,
          password,
          role: parsed.role as unknown as "admin" | "user",
          data: {
            phone: parsed.phone || null,
            status: parsed.status || "active",
          },
        },
        headers: request.headers,
      })
      .catch((err: unknown) => {
        const errorObj = err as { status?: number; code?: string; message?: string } | null;
        if (
          errorObj?.status === 400 ||
          errorObj?.code === "USER_ALREADY_EXISTS" ||
          errorObj?.message?.includes("already exists")
        ) {
          throw new HttpError(409, "conflict");
        }
        throw err;
      });

    const user =
      (res as { user?: { id?: string; name?: string; email?: string } })?.user ??
      (res as { id?: string });
    if (!user || !user.id) {
      throw new HttpError(400, "user_creation_failed");
    }

    if (parsed.role === "doctor") {
      await provisionDoctorAccount(user.id, {
        name: parsed.name,
        specialty: parsed.specialty,
        bio: parsed.bio,
        image: parsed.image,
        credentials: parsed.credentials,
        experienceBadge: parsed.experienceBadge,
        experienceSummary: parsed.experienceSummary,
        languages: parsed.languages,
        comfortFocus: parsed.comfortFocus,
        serviceIds: parsed.serviceIds ? Array.from(new Set(parsed.serviceIds)) : undefined,
        status: parsed.status,
      });
      invalidateClinicCatalogCache();
    }

    const createdRecord = await findAccountByUserId(user.id);

    const accountDTO = createdRecord ? toAccountDTO(createdRecord) : toAccountDTO({
      id: user.id,
      name: parsed.name,
      email: parsed.email,
      phone: parsed.phone,
      role: parsed.role,
      status: parsed.status || "active",
      createdAt: getCairoTodayIso(),
    });

    return NextResponse.json(
      temporaryPassword ? { account: accountDTO, temporaryPassword } : { account: accountDTO },
      {
        status: 201,
        headers: temporaryPassword ? { "Cache-Control": "no-store" } : undefined,
      }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
