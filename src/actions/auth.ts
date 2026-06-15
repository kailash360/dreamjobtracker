"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signInWithGoogle(formData: FormData) {
  const nextPath = formData.get("next");
  const next = typeof nextPath === "string" && nextPath.length > 0 ? nextPath : "/dashboard";
  const headerStore = await headers();
  const origin = headerStore.get("origin") ?? "http://localhost:3000";
  const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl,
    },
  });

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }

  if (!data.url) {
    redirect("/login?error=Unable%20to%20start%20Google%20login");
  }

  redirect(data.url);
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function signInAdminWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const adminEmail = String(process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();

  if (!email || !password) {
    redirect("/login?next=%2Fadmin&error=Email%20and%20password%20are%20required");
  }

  if (!adminEmail || email !== adminEmail) {
    redirect("/login?next=%2Fadmin&error=Unauthorized%20admin%20email");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(`/login?next=%2Fadmin&error=${encodeURIComponent(error.message)}`);
  }

  redirect("/admin");
}

export async function signInWithEmail(formData: FormData) {
  const emailValue = formData.get("email");
  const nextPath = formData.get("next");
  const email = typeof emailValue === "string" ? emailValue.trim() : "";
  const next = typeof nextPath === "string" && nextPath.length > 0 ? nextPath : "/dashboard";

  if (!email) {
    redirect("/login?error=Email%20is%20required");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
    },
  });

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }

  redirect(
    `/login?next=${encodeURIComponent(next)}&email=${encodeURIComponent(
      email,
    )}&success=Enter%20the%206-digit%20OTP%20sent%20to%20your%20email`,
  );
}

export async function verifyEmailOtp(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const otp = String(formData.get("otp") ?? "").trim();
  const next = String(formData.get("next") ?? "/dashboard");

  if (!email || !otp) {
    redirect(`/login?error=Email%20and%20OTP%20are%20required&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token: otp,
    type: "email",
  });

  if (error) {
    redirect(
      `/login?error=${encodeURIComponent(error.message)}&email=${encodeURIComponent(
        email,
      )}&next=${encodeURIComponent(next)}`,
    );
  }

  redirect(next);
}

export async function signUpWithEmail(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const next = String(formData.get("next") ?? "/complete-profile");

  if (!email) {
    redirect("/signup?error=Email%20is%20required");
  }

  const headerStore = await headers();
  const origin = headerStore.get("origin") ?? "http://localhost:3000";
  const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: callbackUrl,
      shouldCreateUser: true,
      data: {
        full_name: fullName,
      },
    },
  });

  if (error) {
    redirect(`/signup?error=${encodeURIComponent(error.message)}`);
  }

  redirect("/signup?success=Check%20your%20email%20for%20a%20magic%20link");
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) {
    redirect("/forgot-password?error=Email%20is%20required");
  }

  const headerStore = await headers();
  const origin = headerStore.get("origin") ?? "http://localhost:3000";
  const redirectTo = `${origin}/forgot-password?mode=recovery`;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    redirect(`/forgot-password?error=${encodeURIComponent(error.message)}`);
  }
  redirect("/forgot-password?success=Password%20reset%20link%20sent");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) {
    redirect("/forgot-password?error=Password%20must%20be%20at%20least%208%20characters");
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    redirect(`/forgot-password?error=${encodeURIComponent(error.message)}`);
  }
  redirect("/login?success=Password%20updated");
}
