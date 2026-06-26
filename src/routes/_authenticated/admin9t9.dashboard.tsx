import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { adminStats } from "@/lib/admin.functions";
import { MessageSquare, Users, Cpu, Activity } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin9t9/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const fn = useServerFn(adminStats);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => fn({}),
  });

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Welcome back, Arslan Ahmed.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat icon={MessageSquare} label="Conversations (24h)" value={data?.conversations ?? "—"} />
        <Stat icon={Activity} label="Messages (24h)" value={data?.messages ?? "—"} />
        <Stat icon={Users} label="Active users (24h)" value={data?.activeUsers ?? "—"} />
        <Stat icon={Cpu} label="Active provider" value={data?.activeProvider ?? "—"} small />
      </div>
      <div className="glass rounded-2xl p-4 md:p-6">
        <h2 className="font-semibold mb-3">Recent messages</h2>
        {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
        <ul className="space-y-2">
          {data?.recent?.map((m: any) => (
            <li key={m.id} className="text-sm border-b border-border/40 pb-2">
              <span className="text-xs text-muted-foreground mr-2">
                {m.chat_sessions?.guest_id}
              </span>
              <span className="text-[10px] uppercase mr-2 text-primary">{m.role}</span>
              <span className="text-foreground/80">{m.content.slice(0, 120)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  small,
}: {
  icon: any;
  label: string;
  value: any;
  small?: boolean;
}) {
  return (
    <div className="glass rounded-2xl p-4">
      <Icon className="h-4 w-4 text-primary mb-2" />
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={small ? "text-base font-semibold mt-1 truncate" : "text-2xl font-bold mt-1"}>
        {value}
      </div>
    </div>
  );
}
