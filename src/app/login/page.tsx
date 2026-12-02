"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput } from "@/components/ui/NeoInput";
import { NeoButton } from "@/components/ui/NeoButton";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") ?? "/projects";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const isEmail = identifier.includes("@") && !identifier.startsWith("@");
      const cleanId = identifier.replace(/^@/, "").trim();

      const res = isEmail
        ? await signIn.email({ email: cleanId, password })
        : await signIn.username({ username: cleanId, password });

      if (res.error) {
        setError(res.error.message ?? "Invalid credentials");
        setLoading(false);
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Unable to sign in. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Info Card */}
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
                Research Lab
              </div>
            </div>
          </div>

          <div className="my-8 space-y-3">
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink leading-none">
              Research Collaboration
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              Structured workspace for mechanistic interpretability, knowledge
              graphs, and side-by-side peer review.
            </p>
          </div>

          <div className="neo-inset p-3 font-mono text-[11px] text-ink-muted space-y-1">
            <div>DEMO // @sato (LEAD) · @lin (RESEARCHER)</div>
            <div>PASS // password123</div>
          </div>
        </NeoCard>

        {/* Right Sign-In Card */}
        <NeoCard
          elevation="low"
          className="lg:col-span-7"
          bodyClassName="p-7 flex flex-col justify-center"
        >
          <div className="border-b border-hairline pb-4 mb-5">
            <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
              ACCESS // LAB WORKSPACE
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
              Sign in to Neural
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-id"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1.5"
              >
                @Username or Email
              </label>
              <NeoInput
                id="login-id"
                type="text"
                required
                placeholder="sato or sato@neural.lab"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="login-pw"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1.5"
              >
                Password
              </label>
              <NeoInput
                id="login-pw"
                type="password"
                required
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
                    ? `/signup?redirect=${encodeURIComponent(redirectTo)}`
                    : "/signup"
                }
                className="font-mono text-xs text-ink-muted hover:text-ink underline underline-offset-4"
              >
                Create account
              </Link>

              <NeoButton type="submit" variant="primary" loading={loading}>
                <span>Enter Lab</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
              </NeoButton>
            </div>
          </form>
        </NeoCard>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <LoginForm />
    </Suspense>
  );
}
