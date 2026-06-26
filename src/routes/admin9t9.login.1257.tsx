import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { checkAdminExists, bootstrapAdmin } from "@/lib/admin.functions";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

export const Route = createFileRoute("/admin9t9/login/1257")({
  component: AdminLogin,
});

function AdminLogin() {
  const navigate = useNavigate();
  const checkFn = useServerFn(checkAdminExists);
  const bootstrapFn = useServerFn(bootstrapAdmin);

  const [mode, setMode] = useState<"loading" | "login" | "setup">("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        navigate({ to: "/_authenticated/admin9t9/dashboard" as never });
      }
    });
    checkFn({})
      .then((r) => setMode(r.exists ? "login" : "setup"))
      .catch(() => setMode("login"));
  }, [checkFn, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "setup") {
        await bootstrapFn({ data: { email, password } });
        toast.success("Admin created. Signing in...");
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setShake(true);
        toast.error("Invalid credentials");
        setTimeout(() => setShake(false), 500);
        return;
      }
      navigate({ to: "/_authenticated/admin9t9/dashboard" as never });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4 bg-background relative overflow-hidden">
      <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
      <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
      <form
        onSubmit={handleSubmit}
        className={`relative z-10 w-full max-w-sm glass rounded-2xl p-6 space-y-4 ${shake ? "animate-[shake_0.4s]" : ""}`}
        style={{ animation: shake ? "shake 0.4s" : undefined }}
      >
        <style>{`@keyframes shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-8px)} 75%{transform:translateX(8px)} }`}</style>
        <div className="flex flex-col items-center gap-2">
          <Logo size={56} />
          <h1 className="text-xl font-bold text-grad">
            {mode === "setup" ? "Set up admin" : "Admin sign in"}
          </h1>
          <p className="text-xs text-muted-foreground text-center">
            {mode === "setup"
              ? "First-time setup: create your admin account."
              : "arslan9t9 admin panel"}
          </p>
        </div>
        {mode !== "loading" && (
          <>
            <input
              type="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-input/50 border border-border px-4 py-2.5 text-sm outline-none focus:ring-2 ring-primary"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-input/50 border border-border px-4 py-2.5 text-sm outline-none focus:ring-2 ring-primary"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl grad-primary text-white font-semibold py-2.5 text-sm disabled:opacity-50 active:scale-[0.98] transition"
            >
              {busy ? "..." : mode === "setup" ? "Create & Sign in" : "Sign in"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
