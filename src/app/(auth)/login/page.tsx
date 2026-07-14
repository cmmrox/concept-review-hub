import Link from "next/link";

import { loginAction } from "@/features/auth/actions";
import { SubmitButton } from "@/components/ui/submit-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="grid min-h-screen bg-surface lg:grid-cols-[1fr_520px]">
      <section className="hidden items-center justify-center p-10 lg:flex">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-primary">Concept Review Hub</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight">
            Bring prototype review back into one trusted workspace.
          </h1>
        </div>
      </section>
      <section className="flex items-center justify-center bg-background p-6">
        <form
          action={loginAction}
          className="w-full max-w-sm rounded border border-border p-6 shadow-panel"
          noValidate
        >
          <h2 className="text-xl font-semibold">Log in</h2>
          {error ? (
            <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <label className="mt-6 block text-sm font-medium" htmlFor="email">
            Email
          </label>
          <input
            autoComplete="email"
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="email"
            name="email"
            required
            type="email"
          />
          <label className="mt-4 block text-sm font-medium" htmlFor="password">
            Password
          </label>
          <input
            autoComplete="current-password"
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="password"
            name="password"
            required
            type="password"
          />
          <SubmitButton className="mt-6 w-full" pendingLabel="Signing in…">
            Continue
          </SubmitButton>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            New workspace?{" "}
            <Link className="font-medium text-primary" href="/register">
              Create account
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
