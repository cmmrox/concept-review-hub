import { AppShell } from "@/components/app-shell/app-shell";
import { logoutAction } from "@/features/auth/actions";
import { requireSession } from "@/features/auth/session";

export default async function AuthenticatedAppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await requireSession();

  return (
    <AppShell
      logoutAction={logoutAction}
      role={session.membership?.role ?? "REVIEWER"}
      userEmail={session.user.email}
      userName={session.user.name}
      workspaceName={session.workspace?.name ?? "Prototype Review Workspace"}
    >
      {children}
    </AppShell>
  );
}
