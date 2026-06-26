import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listSessions, loadSessionFull, sendAdminReply } from "@/lib/admin.functions";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin9t9/messages")({
  component: DirectMessages,
});

function DirectMessages() {
  const listFn = useServerFn(listSessions);
  const loadFn = useServerFn(loadSessionFull);
  const sendFn = useServerFn(sendAdminReply);
  const { data } = useQuery({ queryKey: ["sessions"], queryFn: () => listFn({}) });
  const [sessionId, setSessionId] = useState<string>("");
  const [recent, setRecent] = useState<any[]>([]);
  const [content, setContent] = useState("");

  useEffect(() => {
    if (!sessionId) return;
    loadFn({ data: { sessionId } }).then((r) => setRecent(r.messages.slice(-5)));
  }, [sessionId, loadFn]);

  async function send() {
    if (!sessionId || !content.trim()) return;
    try {
      await sendFn({ data: { sessionId, content } });
      toast.success("Sent");
      setContent("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Direct Messaging</h1>
      <div className="glass rounded-2xl p-4 md:p-6 space-y-4">
        <label className="text-xs text-muted-foreground">
          Select user
          <select
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            className="w-full mt-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-sm"
          >
            <option value="">— pick a session —</option>
            {data?.sessions.map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.guest_id} (last active {new Date(s.last_active).toLocaleString()})
              </option>
            ))}
          </select>
        </label>
        {recent.length > 0 && (
          <div className="text-xs space-y-1 border-l-2 border-primary pl-3">
            <div className="font-semibold text-muted-foreground">Recent context</div>
            {recent.map((m, i) => (
              <div key={i}>
                <span className="uppercase text-[10px] font-bold mr-1 text-primary">{m.role}</span>
                {m.content.slice(0, 120)}
              </div>
            ))}
          </div>
        )}
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Send a message as arslan9t9..."
          className="w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm min-h-[120px]"
        />
        <button
          onClick={send}
          disabled={!sessionId || !content.trim()}
          className="grad-primary text-white px-4 py-2 rounded-lg text-sm disabled:opacity-50"
        >
          Send as arslan9t9
        </button>
      </div>
    </div>
  );
}
