import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  listProviders,
  createProvider,
  updateProvider,
  deleteProvider,
  testProvider,
} from "@/lib/admin.functions";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Play, Power } from "lucide-react";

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

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API Keys</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Keys are stored securely server-side. They are never sent to user browsers.
          </p>
        </div>
        <button onClick={() => setAdding(true)} className="grad-primary text-white px-4 py-2 rounded-xl text-sm flex items-center gap-1.5">
          <Plus className="h-4 w-4" /> Add Provider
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

      <div className="glass rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground border-b border-border">
            <tr>
              <th className="text-left p-3">#</th>
              <th className="text-left p-3">Name</th>
              <th className="text-left p-3">Model</th>
              <th className="text-left p-3">Status</th>
              <th className="text-right p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((p: any) => (
              <tr key={p.id} className="border-b border-border/40">
                <td className="p-3">{p.priority_order}</td>
                <td className="p-3">
                  <div className="font-medium">{p.display_name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {p.provider_type} · key {p.api_key_preview}
                  </div>
                </td>
                <td className="p-3 text-xs">{p.model_name}</td>
                <td className="p-3 text-xs">
                  <span className={p.is_active ? "text-success" : "text-muted-foreground"}>
                    {p.is_active ? "Active" : "Off"}
                  </span>
                  {p.last_status && (
                    <div className="text-[10px] text-muted-foreground">{p.last_status}</div>
                  )}
                </td>
                <td className="p-3 text-right space-x-1">
                  <button
                    onClick={async () => {
                      const r = await testFn({ data: { id: p.id } });
                      r.ok ? toast.success("Provider OK") : toast.error(r.error ?? "Failed");
                      refresh();
                    }}
                    className="p-1.5 text-success hover:bg-success/10 rounded"
                    title="Test"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={async () => {
                      await updateFn({ data: { id: p.id, is_active: !p.is_active } });
                      refresh();
                    }}
                    className="p-1.5 hover:bg-muted rounded"
                    title="Toggle"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={async () => {
                      if (!confirm("Delete provider?")) return;
                      await deleteFn({ data: { id: p.id } });
                      refresh();
                    }}
                    className="p-1.5 text-destructive hover:bg-destructive/10 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
            {(data ?? []).length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground text-sm">
                  No providers yet. Add one to power the AI. The Lovable AI fallback is used if none.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
      <div className="grid md:grid-cols-2 gap-3">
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
    <label className="text-xs">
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
