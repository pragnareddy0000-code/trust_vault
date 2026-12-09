import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";

export default async function HomePage() {
  try {
    const result = await auth.getSession();
    const data = (result as { data?: { user?: { id?: string } } | null })?.data;
    if (data?.user?.id) {
      redirect("/dashboard");
    }
  } catch {
    // Auth env vars may not be configured yet during initial setup
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-10 shadow-2xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
          Zero-Link Architecture • Append-Only Audit
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          TrustVault
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
          Share confidential documents with named users at exact permission
          levels (<strong>view</strong> or <strong>download</strong>). Revoke
          access instantly with zero link leakage, backed by a SHA-256
          hash-chained Postgres audit trail.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-sm font-semibold text-white">
              Deny-by-Default Access
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Private S3 bucket streamed only through server-checked routes. No
              presigned URLs or public links.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-sm font-semibold text-white">
              Immediate Revocation
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Every request checks live grant state in Postgres. Revoked users
              receive 404 immediately.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-sm font-semibold text-white">
              Tamper-Evident Trail
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              DB triggers block UPDATE/DELETE/TRUNCATE and link every entry with
              a SHA-256 hash chain.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/auth/sign-in"
            className="rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Sign in
          </Link>
          <Link
            href="/auth/sign-up"
            className="rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Create account
          </Link>
        </div>
      </div>
    </main>
  );
}

