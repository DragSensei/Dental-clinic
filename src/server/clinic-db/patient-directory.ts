import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import prisma from "@/lib/prisma";

type DirectoryRow = {
  id: string | null;
  patientId: string;
  email: string;
  name: string;
  phone: string;
  hasAccount: boolean;
};

function cursorPrefix(query: string): string {
  const queryKey = createHash("sha256").update(query.toLowerCase()).digest("base64url").slice(0, 16);
  return `rp1.${queryKey}.`;
}

function readAnchor(cursor: string | undefined, prefix: string): string | null {
  if (!cursor?.startsWith(prefix)) return null;
  const encoded = cursor.slice(prefix.length);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(encoded)) return null;
  const decoded = Buffer.from(encoded, "base64url").toString("utf8");
  return /^[A-Za-z0-9_-]+$/.test(decoded) ? decoded : null;
}

export async function readPatientDirectoryPage(query: string, limit: number, cursor?: string) {
  const prefix = cursorPrefix(query);
  const anchorId = readAnchor(cursor, prefix);
  const pattern = `%${query}%`;
  // Keep the unfiltered directory path free of an `query = '' OR ...` predicate
  // so PostgreSQL can consider the normalized-email ordering indexes.
  const accountSearch = query
    ? Prisma.sql` AND (u.name ILIKE ${pattern} OR u.email ILIKE ${pattern} OR u.phone ILIKE ${pattern})`
    : Prisma.empty;
  const guestSearch = query
    ? Prisma.sql` AND (a."patientName" ILIKE ${pattern} OR a.email ILIKE ${pattern} OR a.phone ILIKE ${pattern})`
    : Prisma.empty;
  // Filter the two sources before deduplication, matching the directory's
  // current search behavior. Among matches, accounts take precedence.
  const rows = await prisma.$queryRaw<DirectoryRow[]>`
    WITH accounts AS (
      SELECT DISTINCT ON (LOWER(BTRIM(u.email)))
        u.id, LOWER(BTRIM(u.email)) AS email,
        u.name, COALESCE(u.phone, '') AS phone,
        TO_CHAR(u."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS sort_key
      FROM "user" u
      WHERE u.role = 'patient' ${accountSearch}
      ORDER BY LOWER(BTRIM(u.email)), u."createdAt" DESC, u.id DESC
    ), guests AS (
      SELECT DISTINCT ON (LOWER(BTRIM(a.email)))
        a.id, LOWER(BTRIM(a.email)) AS email,
        a."patientName" AS name, a.phone, a.date || 'T' || a.time AS sort_key
      FROM appointment a
      WHERE TRUE ${guestSearch}
      ORDER BY LOWER(BTRIM(a.email)), a.date DESC, a.time DESC, a.id DESC
    ), directory AS (
      SELECT id, id AS patient_id, email, name, phone, sort_key, 1 AS priority FROM accounts
      UNION ALL
      SELECT NULL, 'guest-' || g.id, g.email, g.name, g.phone, g.sort_key, 0
      FROM guests g
      WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.email = g.email)
    ), anchor AS (
      SELECT priority, sort_key, patient_id FROM directory WHERE patient_id = ${anchorId}
    )
    SELECT d.id, d.patient_id AS "patientId", d.email, d.name, d.phone, d.priority = 1 AS "hasAccount"
    FROM directory d
    LEFT JOIN anchor a ON TRUE
    WHERE a.patient_id IS NULL OR (d.priority, d.sort_key, d.patient_id) < (a.priority, a.sort_key, a.patient_id)
    ORDER BY d.priority DESC, d.sort_key DESC, d.patient_id DESC
    LIMIT ${limit + 1}
  `;
  const patients = rows.slice(0, limit);
  const last = patients[patients.length - 1];
  return {
    patients,
    nextCursor: rows.length > limit && last
      ? prefix + Buffer.from(last.patientId).toString("base64url")
      : null,
  };
}
