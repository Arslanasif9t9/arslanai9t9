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

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Users</h1>
      <div className="glass rounded-2xl overflow-hidden">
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
                <td className="p-3 text-xs">
                  {s.is_blocked ? (
                    <span className="text-destructive">● Blocked</span>
                  ) : (
                    <span className="text-success">● Active</span>
                  )}
                </td>
                <td className="p-3 text-right">
                  <button
                    onClick={() => toggle(s)}
                    className="text-xs px-3 py-1 rounded-lg border border-border hover:bg-muted"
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
