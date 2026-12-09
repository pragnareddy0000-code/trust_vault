import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { auth } from "@/lib/auth/server";

async function signOutAction() {
  "use server";
  await auth.signOut();
  redirect("/auth/sign-in");
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await requireUser();
  } catch {
    redirect("/auth/sign-in");
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="text-lg font-bold tracking-tight text-white"
            >
              TrustVault
            </Link>
            <nav className="flex items-center gap-4 text-sm text-slate-300">
              <Link href="/dashboard" className="hover:text-white">
                Overview
              </Link>
              <Link
                href="/dashboard/my-documents"
                className="hover:text-white"
              >
                My Documents
              </Link>
              <Link
                href="/dashboard/shared-with-me"
                className="hover:text-white"
              >
                Shared with me
              </Link>
              {user.role === "admin" && (
                <Link href="/dashboard/audit" className="text-amber-300 hover:text-amber-200">
                  Admin Audit
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right text-xs">
              <div className="font-medium text-white">{user.email}</div>
              <div className="text-slate-400">Role: {user.role}</div>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}

