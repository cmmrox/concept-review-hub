"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, MessageSquareText, Settings, UploadCloud } from "lucide-react";

import { cn } from "@/lib/cn";

const navigation = [
  { href: "/concepts", label: "Concepts", icon: Boxes, roles: ["OWNER", "ADMIN", "REVIEWER"] },
  { href: "/feedback", label: "Feedback", icon: MessageSquareText, roles: ["OWNER", "ADMIN", "REVIEWER"] },
  { href: "/concepts/upload", label: "Uploads", icon: UploadCloud, roles: ["OWNER", "ADMIN"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["OWNER", "ADMIN"] },
];

type AppShellProps = Readonly<{
  children: React.ReactNode;
  logoutAction: () => Promise<void>;
  role: string;
  userEmail: string;
  userName: string;
  workspaceName: string;
}>;

export function AppShell({
  children,
  logoutAction,
  role,
  userEmail,
  userName,
  workspaceName,
}: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-surface">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-border bg-background p-4 lg:block">
        <Link className="block text-lg font-semibold tracking-tight" href="/concepts">
          Concept Review Hub
        </Link>
        <nav className="mt-8 space-y-1">
          {navigation
            .filter((item) => item.roles.includes(role))
            .map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                className={cn(
                  "flex items-center gap-3 rounded px-3 py-2 text-sm font-medium text-muted-foreground",
                  active && "bg-muted text-foreground",
                )}
                href={item.href}
                key={item.href}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{workspaceName}</p>
            <p className="truncate text-xs text-muted-foreground">{role}</p>
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-medium">{userName}</p>
              <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
            </div>
            <form action={logoutAction}>
              <button
                className="focus-ring rounded border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                type="submit"
              >
                Log out
              </button>
            </form>
          </div>
        </header>
        <main className="p-5 pb-24 lg:pb-5">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border bg-background lg:hidden">
        {navigation
          .filter((item) => item.roles.includes(role))
          .map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground",
                  active && "text-primary",
                )}
                href={item.href}
                key={item.href}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
      </nav>
    </div>
  );
}
