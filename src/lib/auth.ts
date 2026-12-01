import type { ReactElement } from "react";
import crypto from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { Resend } from "resend";
import ForgotPasswordEmail from "@/components/emails/reset-password";
import VerifyEmail from "@/components/emails/verify-email";
import prisma from "@/lib/prisma";
import { envValue } from "@/server/env";

const RESEND_TIMEOUT_MS = 10_000;

const resendApiKey = envValue("RESEND_API_KEY", ["re_..."]);
let resend: Resend | null = null;
if (resendApiKey) {
  resend = new Resend(resendApiKey);
} else {
  console.warn("⚠️ RESEND_API_KEY is not set. Email notifications will be disabled.");
}

export type ClinicEmailPayload = {
  to: string;
  subject: string;
  react: ReactElement;
  label?: string;
};

export type ClinicEmailSendResult =
  | { ok: true; id: string | null }
  | { ok: false; reason: "not_configured" | "api_error" | "timeout" | "exception" };

export type EmailSenderClient = {
  emails: {
    send: (payload: {
      from: string;
      to: string;
      subject: string;
      react: ReactElement;
    }) => Promise<{ data?: { id?: string } | null; error?: unknown }>;
  };
};

/**
 * Sends transactional clinic email via Resend with a bounded timeout and explicit `{ error }` checks.
 * Never throws so auth signup/reset flows degrade gracefully when email delivery fails.
 */
export async function sendClinicEmail(
  input: ClinicEmailPayload,
  options?: {
    client?: EmailSenderClient | null;
    timeoutMs?: number;
  }
): Promise<ClinicEmailSendResult> {
  const client = options && "client" in options ? options.client : resend;
  const label = input.label || "email";
  if (!client) {
    console.warn(`[Email] Cannot send ${label}: RESEND_API_KEY is missing.`);
    return { ok: false, reason: "not_configured" };
  }

  const senderName = envValue("EMAIL_SENDER_NAME") || "BlueHaven Dental";
  const senderAddress = envValue("EMAIL_SENDER_ADDRESS") || "onboarding@resend.dev";
  const from = `${senderName} <${senderAddress}>`;
  const timeoutMs = options?.timeoutMs ?? RESEND_TIMEOUT_MS;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("email_send_timeout")), timeoutMs);
    });
    const result = await Promise.race([
      client.emails.send({
        from,
        to: input.to,
        subject: input.subject,
        react: input.react,
      }),
      timeoutPromise,
    ]);
    if (result?.error) {
      console.error("[Email] Resend returned error:", {
        label,
        error: result.error,
      });
      return { ok: false, reason: "api_error" };
    }
    return { ok: true, id: result?.data?.id ?? null };
  } catch (err) {
    const isTimeout = err instanceof Error && err.message === "email_send_timeout";
    console.error(
      isTimeout ? "[Email] Resend send timed out:" : "[Email] Failed to send email:",
      { label, error: err }
    );
    return { ok: false, reason: isTimeout ? "timeout" : "exception" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const googleClientId = envValue("GOOGLE_CLIENT_ID", [
  "your-google-client-id.apps.googleusercontent.com",
]);
const googleClientSecret = envValue("GOOGLE_CLIENT_SECRET", [
  "your-google-client-secret",
]);
const socialProviders: Record<
  string,
  { clientId: string; clientSecret: string; scope?: string[]; accessType?: string; prompt?: string }
> = {};
if (googleClientId && googleClientSecret) {
  socialProviders.google = {
    clientId: googleClientId,
    clientSecret: googleClientSecret,
    scope: ["openid", "email", "profile", "https://www.googleapis.com/auth/calendar.events"],
    accessType: "offline",
    prompt: "consent",
  };
} else {
  console.warn("⚠️ GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not set. Google OAuth will be disabled.");
}

const configuredSecret = envValue("BETTER_AUTH_SECRET", [
  "your-super-secret-key-here",
]);
if (process.env.NODE_ENV === "production" && !configuredSecret) {
  throw new Error("BETTER_AUTH_SECRET must be configured in production");
}

const globalForAuthSecret = globalThis as typeof globalThis & {
  __devBetterAuthSecret?: string;
};
const resolvedSecret =
  configuredSecret ??
  (globalForAuthSecret.__devBetterAuthSecret ??= crypto.randomBytes(32).toString("hex"));

export const auth = betterAuth({
  secret: resolvedSecret,
  baseURL:
    envValue("BETTER_AUTH_URL") ||
    envValue("NEXT_PUBLIC_BASE_URL") ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined) ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ||
    "http://localhost:3000",
  trustedOrigins: Array.from(
    new Set([
      "https://dentalclinicdemo-one.vercel.app",
      ...(process.env.NODE_ENV !== "production"
        ? ["http://localhost:3000", "http://127.0.0.1:3000"]
        : []),
      ...[
        "VERCEL_PROJECT_PRODUCTION_URL",
        "VERCEL_URL",
        "VERCEL_BRANCH_URL",
        "BETTER_AUTH_URL",
        "NEXT_PUBLIC_BASE_URL",
      ]
        .map((name) => envValue(name))
        .filter((value): value is string => Boolean(value))
        .flatMap((value) => {
          try {
            const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
            return [url.origin];
          } catch {
            return [];
          }
        }),
    ]),
  ),
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendClinicEmail({
        to: user.email,
        subject: "Verify your email",
        react: VerifyEmail({ username: user.name, verifyUrl: url }),
        label: "verification email",
      });
    },
    sendOnSignUp: Boolean(resendApiKey),
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      await sendClinicEmail({
        to: user.email,
        subject: "Reset your password",
        react: ForgotPasswordEmail({
          username: user.name,
          resetUrl: url,
          userEmail: user.email,
        }),
        label: "reset password email",
      });
    },
    requireEmailVerification: Boolean(resendApiKey),
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 10,
    storage: "database",
    customRules: {
      "/get-session": false,
    },
  },
  session: {
    // Bound cookie cache to 60s so client transitions avoid extra PostgreSQL roundtrips
    // while keeping revocation/ban lag tightly bounded.
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },
  socialProviders,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  plugins: [admin({ defaultRole: "patient", adminRoles: ["admin"] }), nextCookies()],
});
