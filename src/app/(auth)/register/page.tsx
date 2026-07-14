import Link from "next/link";

import { registerAction } from "@/features/auth/actions";
import { SubmitButton } from "@/components/ui/submit-button";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface p-6">
      <form
        action={registerAction}
        className="w-full max-w-md rounded border border-border bg-background p-6 shadow-panel"
        noValidate
      >
        <h1 className="text-xl font-semibold">Create account</h1>
        {error ? (
          <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <label className="mt-4 block text-sm font-medium" htmlFor="name">
          Name
          <input
            autoComplete="name"
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="name"
            name="name"
            required
            type="text"
          />
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="email">
          Email
          <input
            autoComplete="email"
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="email"
            name="email"
            required
            type="email"
          />
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="password">
          Password
          <input
            autoComplete="new-password"
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="password"
            minLength={10}
            name="password"
            required
            type="password"
          />
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="workspaceName">
          Workspace name
          <input
            className="mt-2 w-full rounded border border-border px-3 py-2"
            id="workspaceName"
            name="workspaceName"
            required
            type="text"
          />
        </label>
        <SubmitButton className="mt-6 w-full" pendingLabel="Creating workspace…">
          Create workspace
        </SubmitButton>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link className="font-medium text-primary" href="/login">
            Log in
          </Link>
        </p>
      </form>
    </main>
  );
}
