import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listFeedback } from "@/lib/admin.functions";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/admin9t9/feedback")({
  component: FeedbackPage,
});

type Filter = "all" | "positive" | "negative";

function FeedbackPage() {
  const fn = useServerFn(listFeedback);
  const { data, isLoading } = useQuery({ queryKey: ["admin-feedback"], queryFn: () => fn({}) });
  const [filter, setFilter] = useState<Filter>("all");

  const items = (data?.feedback ?? []).filter((f: any) =>
    filter === "all" ? true : filter === "positive" ? f.is_positive : !f.is_positive,
  );
  const total = (data?.positiveCount ?? 0) + (data?.negativeCount ?? 0);
  const positivePct = total === 0 ? 0 : Math.round(((data?.positiveCount ?? 0) / total) * 100);

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Feedback</h1>
        <p className="text-sm text-muted-foreground">User reactions on assistant replies.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="glass rounded-2xl p-4">
          <div className="text-xs text-muted-foreground">Positive</div>
          <div className="text-2xl font-bold text-success mt-1 flex items-center gap-1.5">
            <ThumbsUp className="h-5 w-5" /> {data?.positiveCount ?? 0}
          </div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="text-xs text-muted-foreground">Negative</div>
          <div className="text-2xl font-bold text-destructive mt-1 flex items-center gap-1.5">
            <ThumbsDown className="h-5 w-5" /> {data?.negativeCount ?? 0}
          </div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="text-xs text-muted-foreground">Satisfaction</div>
          <div className="text-2xl font-bold mt-1">{positivePct}%</div>
        </div>
      </div>

      <div className="flex gap-2">
        {(["all", "positive", "negative"] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs capitalize ${
              filter === f ? "grad-primary text-white" : "glass text-muted-foreground"
            }`}>
            {f}
          </button>
        ))}
      </div>

      <div className="glass rounded-2xl p-4 md:p-6">
        {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {!isLoading && items.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">No feedback yet.</p>
        )}
        <ul className="space-y-3">
          {items.map((f: any) => (
            <li key={f.id} className="border-b border-border/40 pb-3 last:border-0 last:pb-0">
              <div className="flex items-start gap-2.5">
                <span className={`shrink-0 h-7 w-7 rounded-full flex items-center justify-center ${
                  f.is_positive ? "bg-success/20 text-success" : "bg-destructive/20 text-destructive"
                }`}>
                  {f.is_positive ? <ThumbsUp className="h-3.5 w-3.5" /> : <ThumbsDown className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="font-mono">{f.chat_sessions?.guest_id ?? "—"}</span>
                    <span>•</span>
                    <span>{new Date(f.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-sm text-foreground/90 mt-1 line-clamp-2">
                    {f.messages?.content ?? <em className="text-muted-foreground">(message deleted)</em>}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
