import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  listNotifications,
  createNotification,
  updateNotification,
  deleteNotification,
} from "@/lib/admin.functions";
import { Plus, Edit2, Trash2, Copy, Power, X } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin9t9/notifications")({
  component: NotificationsPage,
});

const STYLES = [
  { id: "glass", label: "Dark Glass" },
  { id: "purple", label: "Purple Gradient" },
  { id: "amber", label: "Amber" },
  { id: "red", label: "Red Alert" },
];
const FREQ = [
  { id: "every_visit", label: "Every visit" },
  { id: "once_session", label: "Once per session" },
  { id: "once_ever", label: "Once ever" },
  { id: "once_day", label: "Once per day" },
];

const EMOJIS = ["📣", "🎉", "✨", "🔥", "💡", "⚠️", "❤️", "👋", "🚀", "🎁", "📢", "🆕", "💬", "🤖"];

type Notif = {
  id: string;
  title: string;
  message: string;
  icon: string;
  style: string;
  delay_seconds: number;
  frequency: string;
  target_guest: string | null;
  auto_dismiss: boolean;
  auto_dismiss_seconds: number;
  is_active: boolean;
};

function NotificationsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listNotifications);
  const createFn = useServerFn(createNotification);
  const updateFn = useServerFn(updateNotification);
  const deleteFn = useServerFn(deleteNotification);

  const { data } = useQuery({ queryKey: ["notifications"], queryFn: () => listFn({}) });
  const [editing, setEditing] = useState<Partial<Notif> | null>(null);

  const items = (data ?? []) as Notif[];
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });

  return (
    <div className="p-3 sm:p-4 md:p-8 max-w-5xl mx-auto space-y-4 md:space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl md:text-2xl font-bold">Notifications</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Popups shown to users after they open the app.
          </p>
        </div>
        <button
          onClick={() =>
            setEditing({
              title: "",
              message: "",
              icon: "📣",
              style: "glass",
              delay_seconds: 2,
              frequency: "once_session",
              target_guest: "",
              auto_dismiss: false,
              auto_dismiss_seconds: 5,
              is_active: true,
            })
          }
          className="grad-primary text-white px-3 py-2 rounded-xl text-sm flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" /> New
        </button>
      </div>

      <div className="space-y-3">
        {items.length === 0 && (
          <div className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">
            No notifications yet.
          </div>
        )}
        {items.map((n) => (
          <div key={n.id} className="glass rounded-2xl p-4 space-y-2">
            <div className="flex items-start gap-3">
              <div className="text-2xl">{n.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="font-semibold text-sm truncate">{n.title}</div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${n.is_active ? "bg-success/20 text-success" : "bg-muted text-muted-foreground"}`}>
                    {n.is_active ? "Active" : "Paused"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{n.message}</p>
                <div className="text-[10px] text-muted-foreground mt-1">
                  {STYLES.find((s) => s.id === n.style)?.label} · {FREQ.find((f) => f.id === n.frequency)?.label} · {n.delay_seconds}s delay
                  {n.target_guest ? ` · for ${n.target_guest}` : " · all users"}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={async () => {
                  await updateFn({ data: { id: n.id, is_active: !n.is_active } });
                  refresh();
                }}
                className="flex items-center justify-center gap-1 text-xs py-2 rounded-lg bg-muted hover:bg-muted/80"
              >
                <Power className="h-3.5 w-3.5" /> {n.is_active ? "Pause" : "Resume"}
              </button>
              <button
                onClick={() => setEditing(n)}
                className="flex items-center justify-center gap-1 text-xs py-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                onClick={async () => {
                  const { id, ...rest } = n;
                  void id;
                  await createFn({ data: { ...rest, title: `${rest.title} (copy)` } as any });
                  refresh();
                }}
                className="flex items-center justify-center gap-1 text-xs py-2 rounded-lg bg-muted hover:bg-muted/80"
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>
              <button
                onClick={async () => {
                  if (!confirm("Delete notification?")) return;
                  await deleteFn({ data: { id: n.id } });
                  refresh();
                }}
                className="flex items-center justify-center gap-1 text-xs py-2 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <EditModal
          notif={editing}
          onClose={() => setEditing(null)}
          onSave={async (v) => {
            try {
              if (v.id) {
                await updateFn({ data: v as any });
                toast.success("Updated");
              } else {
                await createFn({ data: v as any });
                toast.success("Created");
              }
              setEditing(null);
              refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed");
            }
          }}
        />
      )}
    </div>
  );
}

function EditModal({
  notif,
  onClose,
  onSave,
}: {
  notif: Partial<Notif>;
  onClose: () => void;
  onSave: (v: Partial<Notif>) => Promise<void>;
}) {
  const [f, setF] = useState<Partial<Notif>>(notif);
  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg my-8 rounded-2xl glass p-5 space-y-3 border border-border">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">{notif.id ? "Edit notification" : "New notification"}</h2>
          <button onClick={onClose}><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-2">
          <label className="text-xs">Title</label>
          <input value={f.title ?? ""} onChange={(e) => setF({ ...f, title: e.target.value })}
            className="w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm" />

          <label className="text-xs">Message</label>
          <textarea value={f.message ?? ""} onChange={(e) => setF({ ...f, message: e.target.value })}
            className="w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm min-h-[80px]" />

          <label className="text-xs">Icon</label>
          <div className="flex flex-wrap gap-1">
            {EMOJIS.map((e) => (
              <button key={e}
                onClick={() => setF({ ...f, icon: e })}
                className={`h-9 w-9 rounded-lg text-xl ${f.icon === e ? "bg-primary/30 ring-1 ring-primary" : "bg-muted"}`}>
                {e}
              </button>
            ))}
            <input value={f.icon ?? ""} onChange={(e) => setF({ ...f, icon: e.target.value.slice(0, 4) })}
              className="h-9 w-20 rounded-lg bg-input/50 border border-border px-2 text-sm text-center" placeholder="custom" />
          </div>

          <label className="text-xs">Style</label>
          <div className="grid grid-cols-2 gap-2">
            {STYLES.map((s) => (
              <button key={s.id} onClick={() => setF({ ...f, style: s.id })}
                className={`p-2 rounded-lg text-xs border ${f.style === s.id ? "border-primary bg-primary/10" : "border-border bg-muted/30"}`}>
                {s.label}
              </button>
            ))}
          </div>

          <label className="text-xs">Delay before show: {f.delay_seconds ?? 0}s</label>
          <input type="range" min={0} max={30} value={f.delay_seconds ?? 0}
            onChange={(e) => setF({ ...f, delay_seconds: parseInt(e.target.value) })} className="w-full" />

          <label className="text-xs">Frequency</label>
          <select value={f.frequency ?? "every_visit"} onChange={(e) => setF({ ...f, frequency: e.target.value })}
            className="w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm">
            {FREQ.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>

          <label className="text-xs">Target guest ID (blank = all users)</label>
          <input value={f.target_guest ?? ""} onChange={(e) => setF({ ...f, target_guest: e.target.value })}
            placeholder="e.g. Ali_1234 (optional)"
            className="w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm" />

          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={!!f.auto_dismiss}
              onChange={(e) => setF({ ...f, auto_dismiss: e.target.checked })} />
            Auto-dismiss after {f.auto_dismiss_seconds ?? 5}s
          </label>
          {f.auto_dismiss && (
            <input type="range" min={2} max={60} value={f.auto_dismiss_seconds ?? 5}
              onChange={(e) => setF({ ...f, auto_dismiss_seconds: parseInt(e.target.value) })} className="w-full" />
          )}

          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={f.is_active ?? true}
              onChange={(e) => setF({ ...f, is_active: e.target.checked })} />
            Active
          </label>
        </div>

        <div className="flex gap-2 justify-end pt-2">
          <button onClick={onClose} className="px-4 py-2 text-sm">Cancel</button>
          <button onClick={() => onSave(f)} className="grad-primary text-white px-4 py-2 rounded-lg text-sm">Save</button>
        </div>
      </div>
    </div>
  );
}
