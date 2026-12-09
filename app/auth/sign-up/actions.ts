"use server";

import { redirect } from "next/navigation";
import { syncProfileAndAuditLogin } from "@/lib/auth/current-user";
import { auth } from "@/lib/auth/server";
import type { AuthActionState } from "../sign-in/actions";

export async function signUpWithEmail(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!name || !email || password.length < 8) {
    return {
      error: "Name, valid email, and a password of at least 8 characters are required.",
    };
  }

  const result = await auth.signUp.email({
    name,
    email,
    password,
  });

  if (result.error) {
    return { error: result.error.message || "Could not create account." };
  }

  const sessionRes = await auth.getSession();
  const sessionData = (
    sessionRes as {
      data?: {
        user?: { id?: string; email?: string; name?: string | null };
        session?: { id?: string; token?: string };
      } | null;
    }
  )?.data;

  if (sessionData?.user?.id && sessionData.user.email) {
    await syncProfileAndAuditLogin({
      id: sessionData.user.id,
      email: sessionData.user.email,
      name: sessionData.user.name ?? name,
      sessionId:
        sessionData.session?.id ?? sessionData.session?.token ?? null,
      source: "server_action_signup",
    });
  }

  redirect("/dashboard");
}

