import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, shares } from "@/db/schema";
import { requireUser } from "@/lib/auth/current-user";

export default async function DashboardOverviewPage() {
  const user = await requireUser();

  const [ownedCountRow] = await db
    .select({ value: count() })
    .from(documents)
    .where(and(eq(documents.ownerId, user.id), isNull(documents.deletedAt)));

  const [sharedCountRow] = await db
    .select({ value: count() })
    .from(shares)
    .innerJoin(documents, eq(shares.documentId, documents.id))
    .where(
      and(
        eq(shares.granteeId, user.id),
        isNull(shares.revokedAt),
        isNull(documents.deletedAt)
      )
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Security Vault Overview</h1>
        <p className="mt-1 text-sm text-slate-400">
          Signed in as <span className="text-slate-200">{user.email}</span> (
          {user.role}).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/dashboard/my-documents"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-sky-500/40"
        >
          <div className="text-xs font-medium uppercase text-slate-400">
            Owned Documents
          </div>
          <div className="mt-2 text-3xl font-bold text-white">
            {ownedCountRow?.value ?? 0}
          </div>
          <div className="mt-2 text-xs text-sky-400">
            Upload, share, revoke &rarr;
          </div>
        </Link>

        <Link
          href="/dashboard/shared-with-me"
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-sky-500/40"
        >
          <div className="text-xs font-medium uppercase text-slate-400">
            Shared With Me
          </div>
          <div className="mt-2 text-3xl font-bold text-white">
            {sharedCountRow?.value ?? 0}
          </div>
          <div className="mt-2 text-xs text-sky-400">
            View or download granted files &rarr;
          </div>
        </Link>

        {user.role === "admin" && (
          <Link
            href="/dashboard/audit"
            className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-6 transition hover:border-amber-400/60"
          >
            <div className="text-xs font-medium uppercase text-amber-300">
              Global Audit Trail
            </div>
            <div className="mt-2 text-lg font-semibold text-white">
              Inspect &amp; Verify Chain
            </div>
            <div className="mt-2 text-xs text-amber-300">
              Open admin audit log &rarr;
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}

