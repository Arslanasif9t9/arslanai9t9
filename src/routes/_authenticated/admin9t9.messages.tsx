import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listSessions, loadSessionFull, sendAdminReply, setSessionAi,
} from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { ArrowLeft, Send, MessageSquare, Search, Bot } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin9t9/messages")({
  component: MessagesPage,
});

function timeAgo(d: string) {
  const ms = Date.now() - new Date(d).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function MessagesPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSessions);
  const loadFn = useServerFn(loadSessionFull);
  const replyFn = useServerFn(sendAdminReply);
  const aiFn = useServerFn(setSessionAi);

  const { data: list } = useQuery({
    queryKey: ["sessions"], queryFn: () => listFn({}), refetchInterval: 15000,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [conv, setConv] = useState<{ session: any; messages: any[] } | null>(null);
  const [reply, setReply] = useState("");
  const [search, setSearch] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selected) { setConv(null); return; }
    loadFn({ data: { sessionId: selected } }).then(setConv);
  }, [selected, loadFn]);

  useEffect(() => {
    if (!selected) return;
    const ch = supabase
      .channel(`dm-${selected}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `session_id=eq.${selected}` },
        (payload) => {
          setConv((c) => c ? { ...c, messages: [...c.messages, payload.new as any] } : c);
        })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [selected]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [conv?.messages.length]);

  async function send() {
    if (!selected || !reply.trim()) return;
    try {
      await replyFn({ data: { sessionId: selected, content: reply } });
      setReply("");
      qc.invalidateQueries({ queryKey: ["sessions"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function toggleAi() {
    if (!conv) return;
    const next = !conv.session.ai_enabled;
    try {
      await aiFn({ data: { sessionId: conv.session.id, enabled: next } });
      setConv({ ...conv, session: { ...conv.session, ai_enabled: next } });
      toast.success(next ? "AI responses enabled" : "AI responses disabled");
      qc.invalidateQueries({ queryKey: ["sessions"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const sessions = (list?.sessions ?? []).filter((s: any) =>
    s.guest_id.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="h-[calc(100dvh-56px)] md:h-[100dvh] flex">
      <aside className={`${selected ? "hidden md:flex" : "flex"} w-full md:w-80 flex-col border-r border-border glass`}>
        <div className="p-4 border-b border-border space-y-3">
          <h1 className="text-xl font-bold">Messages</h1>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users..."
              className="w-full rounded-lg bg-input/50 border border-border pl-9 pr-3 py-2 text-sm" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {sessions.length === 0 && (
            <p className="p-6 text-sm text-muted-foreground text-center">No users found.</p>
          )}
          {sessions.map((s: any) => (
            <button key={s.id} onClick={() => setSelected(s.id)}
              className={`w-full text-left p-3 border-b border-border/40 hover:bg-muted/30 flex gap-3 items-center ${
                selected === s.id ? "bg-muted/50" : ""
              }`}>
              <div className="h-10 w-10 shrink-0 rounded-full grad-primary flex items-center justify-center text-white font-bold text-sm">
                {s.guest_id[0]?.toUpperCase() ?? "G"}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm truncate">{s.guest_id}</div>
                  <div className="text-[10px] text-muted-foreground shrink-0">{timeAgo(s.last_active)} ago</div>
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {s.total_messages} msgs
                  {s.is_blocked && <span className="ml-2 text-destructive">· blocked</span>}
                  {s.ai_enabled === false && <span className="ml-2 text-admin">· AI off</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      <section className={`${selected ? "flex" : "hidden md:flex"} flex-1 flex-col min-w-0 bg-background`}>
        {!conv ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
            <MessageSquare className="h-12 w-12 text-muted-foreground mb-3" />
            <h2 className="font-semibold">Select a conversation</h2>
            <p className="text-sm text-muted-foreground mt-1">Choose a user on the left to start messaging.</p>
          </div>
        ) : (
          <>
            <header className="shrink-0 px-4 py-3 border-b border-border flex items-center gap-3 glass">
              <button onClick={() => setSelected(null)} className="md:hidden p-1 -ml-1 text-muted-foreground">
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="h-9 w-9 shrink-0 rounded-full grad-primary flex items-center justify-center text-white font-bold text-sm">
                {conv.session.guest_id[0]?.toUpperCase() ?? "G"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm truncate">{conv.session.guest_id}</div>
                <div className="text-[10px] text-muted-foreground">Active {timeAgo(conv.session.last_active)} ago</div>
              </div>
              <button onClick={toggleAi}
                className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full transition ${
                  conv.session.ai_enabled === false
                    ? "bg-muted text-muted-foreground"
                    : "bg-success/20 text-success"
                }`}>
                <Bot className="h-3.5 w-3.5" />
                AI {conv.session.ai_enabled === false ? "Off" : "On"}
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
              {conv.messages.map((m: any) => (<DMBubble key={m.id} m={m} />))}
              <div ref={endRef} />
            </div>

            <footer className="shrink-0 border-t border-border bg-background/85 backdrop-blur-xl px-3 py-3 flex items-end gap-2"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}>
              <textarea value={reply} onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="Message as arslan9t9..." rows={1}
                className="flex-1 resize-none rounded-2xl bg-input/50 border border-border px-4 py-2.5 text-sm outline-none focus:ring-2 ring-primary max-h-32" />
              <button onClick={send} disabled={!reply.trim()}
                className="h-10 w-10 shrink-0 rounded-full grad-primary flex items-center justify-center text-white disabled:opacity-40">
                <Send className="h-4 w-4" />
              </button>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}

function DMBubble({ m }: { m: any }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] grad-primary text-white px-3.5 py-2 rounded-2xl rounded-br-md text-sm whitespace-pre-wrap">{m.content}</div>
      </div>
    );
  }
  if (m.role === "admin") {
    return (
      <div className="flex gap-2">
        <Logo size={28} />
        <div className="max-w-[75%]">
          <div className="text-[10px] mb-1 font-semibold text-admin">You (Admin)</div>
          <div className="px-3.5 py-2 rounded-2xl rounded-bl-md text-sm whitespace-pre-wrap border border-admin/40"
            style={{ background: "rgba(255,184,48,0.18)" }}>{m.content}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <Logo size={28} />
      <div className="max-w-[75%] glass px-3.5 py-2 rounded-2xl rounded-bl-md text-sm whitespace-pre-wrap">{m.content}</div>
    </div>
  );
}
