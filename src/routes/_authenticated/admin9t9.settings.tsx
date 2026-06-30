import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getAdminProfile, saveAdminProfile } from "@/lib/admin.functions";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin9t9/settings")({
  component: SettingsPage,
});

const DEFAULT_FMT = {
  enabled: true, bold: true, italic: true, code: true,
  inline_code: true, headings: true, bullets: true,
  numbered: true, copy_button: true, enable_run_button: false,
};

const FMT_LABELS: Record<string, string> = {
  enabled: "Enable Markdown Rendering (master)",
  bold: "Bold (**text**)",
  italic: "Italic (*text*)",
  code: "Code blocks (```code```)",
  inline_code: "Inline code (`code`)",
  headings: "Headings (# ## ###)",
  bullets: "Bullet lists (- item)",
  numbered: "Numbered lists (1. item)",
  copy_button: "Copy button on code blocks",
  enable_run_button: "Run button on HTML code blocks (live preview)",
};

function SettingsPage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getAdminProfile);
  const saveFn = useServerFn(saveAdminProfile);
  const { data } = useQuery({ queryKey: ["admin-profile"], queryFn: () => getFn({}) });
  const [cfg, setCfg] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    if (data && !cfg) {
      setCfg({ ...DEFAULT_FMT, ...((data.formatting_config as Record<string, boolean>) ?? {}) });
    }
  }, [data, cfg]);

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!data || !cfg) return;
      await saveFn({ data: { ...(data as any), skills: (data as any).skills ?? [], formatting_config: cfg } });
    },
    onSuccess: () => { toast.success("Settings saved"); qc.invalidateQueries({ queryKey: ["admin-profile"] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  if (!cfg) return <div className="p-8 text-sm text-muted-foreground">Loading...</div>;

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">Response formatting and chat behavior.</p>
      </div>

      <div className="glass rounded-2xl p-4 md:p-6 space-y-3">
        <h2 className="font-semibold">Response Formatting</h2>
        <p className="text-xs text-muted-foreground">
          Control which Markdown features get rendered in AI replies. Disabled features render as plain text.
        </p>
        <div className="grid sm:grid-cols-2 gap-2">
          {Object.keys(FMT_LABELS).map((k) => (
            <label key={k} className={`flex items-center gap-2 text-xs p-2 rounded-lg cursor-pointer ${
              cfg[k] ? "bg-primary/10" : "bg-muted/30"
            }`}>
              <input type="checkbox" checked={!!cfg[k]} onChange={() => setCfg({ ...cfg, [k]: !cfg[k] })} />
              <span>{FMT_LABELS[k]}</span>
            </label>
          ))}
        </div>
      </div>

      <button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}
        className="w-full rounded-xl grad-primary text-white font-semibold py-3">
        {saveMut.isPending ? "Saving..." : "Save settings"}
      </button>
    </div>
  );
}
