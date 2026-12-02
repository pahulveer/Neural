"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { signUp } from "@/lib/auth-client";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput } from "@/components/ui/NeoInput";
import { NeoButton } from "@/components/ui/NeoButton";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") ?? "/projects";

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanUsername = username.replace(/^@/, "").trim().toLowerCase();
      const res = await signUp.email({
        name: name.trim(),
        username: cleanUsername,
        email: email.trim(),
        password,
      });

      if (res.error) {
        setError(res.error.message ?? "Could not create account");
        setLoading(false);
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Signup failed. Please check your details.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <NeoCard
          elevation="medium"
          className="lg:col-span-5"
          bodyClassName="p-7 flex flex-col justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="neo-raised w-9 h-9 rounded-[8px] flex items-center justify-center font-sans font-bold text-base text-ink">
              N
            </div>
            <div>
              <div className="font-sans font-bold text-base tracking-tight text-ink leading-none">
                NEURAL
              </div>
              <div className="font-mono text-[10px] text-ink-muted uppercase tracking-widest mt-0.5">
                Onboarding
              </div>
            </div>
          </div>

          <div className="my-8 space-y-3">
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink leading-none">
              Claim Your @Handle
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              Receive direct lab invitations, co-author circuit graphs, and
              review experimental milestones side-by-side.
            </p>
          </div>

          <div className="neo-inset p-3 font-mono text-[11px] text-ink-muted">
            WARM ARCHITECTURAL PAPER // NEO-SKEUO KIT
          </div>
        </NeoCard>

        <NeoCard
          elevation="low"
          className="lg:col-span-7"
          bodyClassName="p-7 flex flex-col justify-center"
        >
          <div className="border-b border-hairline pb-4 mb-5">
            <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
              REGISTER // LAB ACCOUNT
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
              Create your account
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="su-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Full Name
              </label>
              <NeoInput
                id="su-name"
                type="text"
                required
                placeholder="Dr. M. Reyes"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="su-username"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                @Username
              </label>
              <NeoInput
                id="su-username"
                type="text"
                required
                placeholder="mreyes"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="su-email"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Email
              </label>
              <NeoInput
                id="su-email"
                type="email"
                required
                placeholder="reyes@neural.lab"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="su-pw"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Password (min 8 chars)
              </label>
              <NeoInput
                id="su-pw"
                type="password"
                required
                minLength={8}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <p className="font-mono text-xs text-ink font-semibold" role="alert">
                {error}
              </p>
            )}

            <div className="pt-2 flex items-center justify-between gap-4">
              <Link
                href={
                  redirectTo !== "/projects"
                    ? `/login?redirect=${encodeURIComponent(redirectTo)}`
                    : "/login"
                }
                className="font-mono text-xs text-ink-muted hover:text-ink underline underline-offset-4"
              >
                Already have an account?
              </Link>

              <NeoButton type="submit" variant="primary" loading={loading}>
                <span>Create Account</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
              </NeoButton>
            </div>
          </form>
        </NeoCard>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <SignupForm />
    </Suspense>
  );
}
