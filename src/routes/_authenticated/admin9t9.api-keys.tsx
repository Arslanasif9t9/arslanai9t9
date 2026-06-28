import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listProviders,
  createProvider,
  updateProvider,
  deleteProvider,
  testProvider,
} from "@/lib/admin.functions";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Play, Power, ChevronUp, ChevronDown } from "lucide-react";

const TEMPLATES: Record<string, { endpoint: string; model: string }> = {
  gemini: {
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
    model: "gemini-1.5-flash",
  },
  groq: { endpoint: "https://api.groq.com/openai/v1/chat/completions", model: "llama3-8b-8192" },
  nvidia: { endpoint: "https://integrate.api.nvidia.com/v1/chat/completions", model: "meta/llama-3.1-8b-instruct" },
  openai: { endpoint: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
  custom: { endpoint: "", model: "" },
};

export const Route = createFileRoute("/_authenticated/admin9t9/api-keys")({
  component: ApiKeys,
});

function ApiKeys() {
  const qc = useQueryClient();
  const listFn = useServerFn(listProviders);
  const createFn = useServerFn(createProvider);
  const updateFn = useServerFn(updateProvider);
  const deleteFn = useServerFn(deleteProvider);
  const testFn = useServerFn(testProvider);

  const { data } = useQuery({ queryKey: ["providers"], queryFn: () => listFn({}) });
  const [adding, setAdding] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ["providers"] });

  const items = (data ?? []) as any[];

  async function swap(a: any, b: any) {
    // swap priority_order values
    await updateFn({ data: { id: a.id, priority_order: b.priority_order } });
    await updateFn({ data: { id: b.id, priority_order: a.priority_order } });
    refresh();
  }

  async function moveUp(idx: number) {
    if (idx <= 0) return;
    await swap(items[idx], items[idx - 1]);
  }
  async function moveDown(idx: number) {
    if (idx >= items.length - 1) return;
    await swap(items[idx], items[idx + 1]);
  }

  return (
    <div className="p-3 sm:p-4 md:p-8 max-w-5xl mx-auto space-y-4 md:space-y-6 w-full">
      <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold">API Keys</h1>
          <p className="text-[11px] md:text-xs text-muted-foreground mt-1">
            Keys are stored server-side. Reorder to set fallback priority.
          </p>
        </div>
        <button
          onClick={() => setAdding(true)}
          className="grad-primary text-white px-3 py-2 rounded-xl text-xs md:text-sm flex items-center gap-1.5 shrink-0"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      {adding && (
        <ProviderForm
          onSave={async (v) => {
            await createFn({ data: v });
            toast.success("Provider added");
            setAdding(false);
            refresh();
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {/* Cards (all screen sizes — mobile-first, scales fine on desktop) */}
      <div className="space-y-3">
        {items.length === 0 && (
          <div className="glass rounded-2xl p-6 text-center text-sm text-muted-foreground">
            No providers yet. Add one or rely on the Lovable AI fallback.
          </div>
        )}
        {items.map((p, idx) => (
          <div key={p.id} className="glass rounded-2xl p-3 md:p-4 space-y-3">
            <div className="flex items-start gap-2">
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  onClick={() => moveUp(idx)}
                  disabled={idx === 0}
                  className="p-1 rounded hover:bg-muted disabled:opacity-30"
                  aria-label="Move up"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  onClick={() => moveDown(idx)}
                  disabled={idx === items.length - 1}
                  className="p-1 rounded hover:bg-muted disabled:opacity-30"
                  aria-label="Move down"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold text-sm truncate">{p.display_name}</div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full ${
                      p.is_active ? "bg-success/20 text-success" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {p.is_active ? "Active" : "Off"}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5 break-all">
                  {p.provider_type} · {p.model_name}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5 break-all">
                  Priority #{p.priority_order} · key {p.api_key_preview}
                </div>
                {p.last_status && (
                  <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                    {p.last_status}
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <button
                onClick={async () => {
                  const r = await testFn({ data: { id: p.id } });
                  r.ok ? toast.success("Provider OK") : toast.error(r.error ?? "Failed");
                  refresh();
                }}
                className="flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg bg-success/10 text-success hover:bg-success/20"
              >
                <Play className="h-3.5 w-3.5" /> Test
              </button>
              <button
                onClick={async () => {
                  await updateFn({ data: { id: p.id, is_active: !p.is_active } });
                  refresh();
                }}
                className="flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg bg-muted hover:bg-muted/80"
              >
                <Power className="h-3.5 w-3.5" /> Toggle
              </button>
              <button
                onClick={() => moveUp(idx)}
                disabled={idx === 0}
                className="flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg bg-muted hover:bg-muted/80 disabled:opacity-40"
              >
                <ChevronUp className="h-3.5 w-3.5" /> Up
              </button>
              <button
                onClick={async () => {
                  if (!confirm("Delete provider?")) return;
                  await deleteFn({ data: { id: p.id } });
                  refresh();
                }}
                className="flex items-center justify-center gap-1.5 text-xs py-2 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProviderForm({ onSave, onCancel }: { onSave: (v: any) => Promise<void>; onCancel: () => void }) {
  const [type, setType] = useState<string>("gemini");
  const [form, setForm] = useState({
    display_name: "",
    api_key: "",
    model_name: TEMPLATES.gemini.model,
    endpoint_url: TEMPLATES.gemini.endpoint,
    priority_order: 1,
    is_active: true,
  });

  function setTypeAndDefaults(t: string) {
    setType(t);
    setForm((f) => ({
      ...f,
      model_name: TEMPLATES[t].model || f.model_name,
      endpoint_url: TEMPLATES[t].endpoint || f.endpoint_url,
    }));
  }

  return (
    <div className="glass rounded-2xl p-4 md:p-6 space-y-3">
      <h2 className="font-semibold">New provider</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs">
          Provider type
          <select
            value={type}
            onChange={(e) => setTypeAndDefaults(e.target.value)}
            className="w-full mt-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-sm"
          >
            <option value="gemini">Gemini</option>
            <option value="groq">Groq</option>
            <option value="nvidia">NVIDIA</option>
            <option value="openai">OpenAI</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <Inp label="Display name" v={form.display_name} on={(v) => setForm({ ...form, display_name: v })} />
        <Inp label="API key" v={form.api_key} on={(v) => setForm({ ...form, api_key: v })} pw />
        <Inp label="Model name" v={form.model_name} on={(v) => setForm({ ...form, model_name: v })} />
        <Inp label="Endpoint URL" v={form.endpoint_url} on={(v) => setForm({ ...form, endpoint_url: v })} />
        <Inp
          label="Priority"
          v={String(form.priority_order)}
          on={(v) => setForm({ ...form, priority_order: parseInt(v) || 1 })}
        />
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="px-4 py-2 text-sm">Cancel</button>
        <button
          onClick={() => onSave({ provider_type: type, ...form })}
          className="grad-primary text-white px-4 py-2 rounded-lg text-sm"
        >
          Save
        </button>
      </div>
    </div>
  );
}

function Inp({ label, v, on, pw }: { label: string; v: string; on: (v: string) => void; pw?: boolean }) {
  return (
    <label className="text-xs block min-w-0">
      {label}
      <input
        type={pw ? "password" : "text"}
        value={v}
        onChange={(e) => on(e.target.value)}
        className="w-full mt-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-sm"
      />
    </label>
  );
}
