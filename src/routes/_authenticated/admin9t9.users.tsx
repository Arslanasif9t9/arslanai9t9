import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listSessions, setBlocked } from "@/lib/admin.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin9t9/users")({
  component: UsersPage,
});

function UsersPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSessions);
  const blockFn = useServerFn(setBlocked);
  const { data } = useQuery({ queryKey: ["sessions"], queryFn: () => listFn({}) });

  async function toggle(s: any) {
    if (!confirm(s.is_blocked ? `Unblock ${s.guest_id}?` : `Block ${s.guest_id}?`)) return;
    try {
      await blockFn({ data: { sessionId: s.id, blocked: !s.is_blocked } });
      qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success("Updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  function StatusBadge({ blocked }: { blocked: boolean }) {
    return blocked ? (
      <span className="text-[10px] px-2 py-0.5 rounded-full bg-destructive/20 text-destructive font-semibold">
        Blocked
      </span>
    ) : (
      <span className="text-[10px] px-2 py-0.5 rounded-full bg-success/20 text-success font-semibold">
        Active
      </span>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Users</h1>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {data?.sessions.map((s: any) => (
          <div
            key={s.id}
            className="rounded-xl p-4 space-y-3"
            style={{ background: "#12121A" }}
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm truncate">{s.guest_id}</div>
              <StatusBadge blocked={s.is_blocked} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
              <div>
                <div className="text-foreground font-semibold">{s.total_messages}</div>
                <div>Messages</div>
              </div>
              <div>
                <div className="text-foreground font-semibold">
                  {new Date(s.first_seen).toLocaleDateString()}
                </div>
                <div>First seen</div>
              </div>
              <div>
                <div className="text-foreground font-semibold">
                  {new Date(s.last_active).toLocaleDateString()}
                </div>
                <div>Last active</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href="/admin9t9/chats"
                className="text-xs text-center py-2 rounded-lg border border-primary/50 text-primary hover:bg-primary/10"
              >
                View Chat
              </a>
              <button
                onClick={() => toggle(s)}
                className={`text-xs py-2 rounded-lg border ${
                  s.is_blocked
                    ? "border-success/50 text-success hover:bg-success/10"
                    : "border-destructive/50 text-destructive hover:bg-destructive/10"
                }`}
              >
                {s.is_blocked ? "Unblock" : "Block"}
              </button>
            </div>
          </div>
        ))}
        {(data?.sessions ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-12">No users yet.</p>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block glass rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground border-b border-border">
            <tr>
              <th className="text-left p-3">Guest ID</th>
              <th className="text-left p-3">Messages</th>
              <th className="text-left p-3">First seen</th>
              <th className="text-left p-3">Last active</th>
              <th className="text-left p-3">Status</th>
              <th className="text-right p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data?.sessions.map((s: any) => (
              <tr key={s.id} className="border-b border-border/40">
                <td className="p-3 font-medium">{s.guest_id}</td>
                <td className="p-3 text-xs">{s.total_messages}</td>
                <td className="p-3 text-xs">{new Date(s.first_seen).toLocaleString()}</td>
                <td className="p-3 text-xs">{new Date(s.last_active).toLocaleString()}</td>
                <td className="p-3">
                  <StatusBadge blocked={s.is_blocked} />
                </td>
                <td className="p-3 text-right">
                  <button
                    onClick={() => toggle(s)}
                    className={`text-xs px-3 py-1 rounded-lg border ${
                      s.is_blocked
                        ? "border-success/50 text-success hover:bg-success/10"
                        : "border-destructive/50 text-destructive hover:bg-destructive/10"
                    }`}
                  >
                    {s.is_blocked ? "Unblock" : "Block"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
