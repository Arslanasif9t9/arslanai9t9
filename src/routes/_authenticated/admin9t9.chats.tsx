import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listSessions, loadSessionFull, sendAdminReply } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin9t9/chats")({
  component: ChatsPage,
});

function ChatsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSessions);
  const loadFn = useServerFn(loadSessionFull);
  const replyFn = useServerFn(sendAdminReply);

  const { data: list } = useQuery({ queryKey: ["sessions"], queryFn: () => listFn({}) });
  const [selected, setSelected] = useState<string | null>(null);
  const [conv, setConv] = useState<{ session: any; messages: any[] } | null>(null);
  const [reply, setReply] = useState("");

  useEffect(() => {
    if (!selected) return;
    loadFn({ data: { sessionId: selected } }).then(setConv);
  }, [selected, loadFn]);

  useEffect(() => {
    if (!selected) return;
    const ch = supabase
      .channel(`adm-${selected}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `session_id=eq.${selected}` },
        (payload) => {
          setConv((c) => (c ? { ...c, messages: [...c.messages, payload.new] } : c));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [selected]);

  async function send() {
    if (!selected || !reply.trim()) return;
    try {
      await replyFn({ data: { sessionId: selected, content: reply } });
      setReply("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const sessions = list?.sessions ?? [];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto h-full">
      <h1 className="text-2xl font-bold mb-4">Chats</h1>
      <div className="grid md:grid-cols-[280px_1fr] gap-4 h-[calc(100vh-160px)]">
        <div className="glass rounded-2xl overflow-y-auto">
          {sessions.map((s: any) => (
            <button
              key={s.id}
              onClick={() => setSelected(s.id)}
              className={`w-full text-left p-3 border-b border-border/40 hover:bg-muted/30 ${
                selected === s.id ? "bg-muted/50" : ""
              }`}
            >
              <div className="flex justify-between items-center">
                <div className="font-medium text-sm">{s.guest_id}</div>
                {s.is_blocked && <span className="text-[10px] text-destructive">blocked</span>}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {s.total_messages} msgs · {new Date(s.last_active).toLocaleString()}
              </div>
            </button>
          ))}
          {sessions.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">No sessions yet.</p>
          )}
        </div>
        <div className="glass rounded-2xl flex flex-col min-h-0">
          {!conv ? (
            <p className="p-6 text-sm text-muted-foreground">Select a session.</p>
          ) : (
            <>
              <div className="p-3 border-b border-border text-sm font-medium">
                {conv.session.guest_id}
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {conv.messages.map((m: any) => (
                  <div key={m.id} className="text-sm">
                    <span className="text-[10px] uppercase font-bold mr-2 text-primary">
                      {m.role}
                    </span>
                    <span className="whitespace-pre-wrap">{m.content}</span>
                    <div className="text-[10px] text-muted-foreground">
                      {new Date(m.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-3 border-t border-border flex gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="Reply as arslan9t9 Admin..."
                  className="flex-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-sm"
                />
                <button
                  onClick={send}
                  className="grad-primary text-white px-4 py-2 rounded-lg text-sm"
                >
                  Send
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
