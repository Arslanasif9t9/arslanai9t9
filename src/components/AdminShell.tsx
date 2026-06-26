import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { LayoutDashboard, MessageSquare, User, Key, Users, Send, LogOut } from "lucide-react";

const nav = [
  { to: "/_authenticated/admin9t9/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/_authenticated/admin9t9/chats", label: "Chats", icon: MessageSquare },
  { to: "/_authenticated/admin9t9/profile", label: "My Profile", icon: User },
  { to: "/_authenticated/admin9t9/api-keys", label: "API Keys", icon: Key },
  { to: "/_authenticated/admin9t9/users", label: "Users", icon: Users },
  { to: "/_authenticated/admin9t9/messages", label: "Messages", icon: Send },
];

export function AdminShell() {
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/admin9t9/login/1257" });
  }

  return (
    <div className="min-h-[100dvh] flex bg-background text-foreground">
      {/* Sidebar */}
      <aside className="hidden md:flex w-60 flex-col border-r border-border glass">
        <div className="px-5 py-5 flex items-center gap-2.5 border-b border-border">
          <Logo size={32} />
          <div>
            <div className="text-sm font-bold text-grad leading-none">arslan9t9</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">Admin</div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {nav.map((n) => {
            const active = path === n.to.replace("/_authenticated", "");
            return (
              <Link
                key={n.to}
                to={n.to as never}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                  active
                    ? "grad-primary text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <button
          onClick={logout}
          className="m-3 flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-destructive rounded-lg"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-border glass">
          <div className="flex items-center gap-2">
            <Logo size={28} />
            <span className="text-sm font-bold text-grad">arslan9t9 Admin</span>
          </div>
          <button onClick={logout} className="text-xs text-muted-foreground">
            <LogOut className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto pb-20 md:pb-0">
          <Outlet />
        </div>
        {/* mobile bottom tabs */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 glass border-t border-border grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">
          {nav.map((n) => {
            const active = path === n.to.replace("/_authenticated", "");
            return (
              <Link
                key={n.to}
                to={n.to as never}
                className={`flex flex-col items-center gap-0.5 py-2 text-[10px] ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <n.icon className="h-4 w-4" />
                <span className="truncate w-full text-center px-1">{n.label.split(" ")[0]}</span>
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}
