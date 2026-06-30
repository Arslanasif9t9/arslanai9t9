import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getAdminProfile, saveAdminProfile, uploadProfilePicture,
  listGallery, uploadGalleryPhoto, deleteGalleryPhoto, galleryStats,
} from "@/lib/admin.functions";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { X, Trash2, Plus, HardDrive } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin9t9/profile")({
  component: ProfilePage,
});

const DEFAULT_FMT = {
  enabled: true, bold: true, italic: true, code: true,
  inline_code: true, headings: true, bullets: true,
  numbered: true, copy_button: true,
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
};

function ProfilePage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getAdminProfile);
  const saveFn = useServerFn(saveAdminProfile);
  const upFn = useServerFn(uploadProfilePicture);
  const listGalleryFn = useServerFn(listGallery);
  const uploadGalleryFn = useServerFn(uploadGalleryPhoto);
  const delGalleryFn = useServerFn(deleteGalleryPhoto);

  const { data } = useQuery({ queryKey: ["admin-profile"], queryFn: () => getFn({}) });
  const { data: gallery } = useQuery({ queryKey: ["admin-gallery"], queryFn: () => listGalleryFn({}) });

  const [form, setForm] = useState<any>(null);
  const [skillInput, setSkillInput] = useState("");

  useEffect(() => {
    if (data && !form) {
      setForm({
        ...data,
        skills: Array.isArray(data.skills) ? data.skills : [],
        formatting_config: { ...DEFAULT_FMT, ...((data.formatting_config as Record<string, boolean>) ?? {}) },
      });
    }
  }, [data, form]);

  const saveMut = useMutation({
    mutationFn: (d: any) => saveFn({ data: d }),
    onSuccess: () => {
      toast.success("Profile saved");
      qc.invalidateQueries({ queryKey: ["admin-profile"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const r = await upFn({ data: { filename: f.name, dataUrl: reader.result as string } });
        setForm((s: any) => ({ ...s, profile_picture_url: r.url }));
        toast.success("Picture uploaded");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Upload failed");
      }
    };
    reader.readAsDataURL(f);
  }

  async function handleGalleryFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      await new Promise<void>((resolve) => {
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            await uploadGalleryFn({ data: { filename: file.name, dataUrl: reader.result as string } });
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Upload failed");
          }
          resolve();
        };
        reader.readAsDataURL(file);
      });
    }
    qc.invalidateQueries({ queryKey: ["admin-gallery"] });
    toast.success(`${files.length} photo(s) uploaded`);
    e.target.value = "";
  }

  if (!form) return <div className="p-8 text-sm text-muted-foreground">Loading...</div>;

  function addSkill() {
    const s = skillInput.trim();
    if (!s) return;
    setForm((f: any) => ({ ...f, skills: [...f.skills, s] }));
    setSkillInput("");
  }

  function toggleFmt(key: string) {
    setForm((f: any) => ({
      ...f,
      formatting_config: { ...f.formatting_config, [key]: !f.formatting_config[key] },
    }));
  }

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">My Profile</h1>

      <div className="glass rounded-2xl p-4 md:p-6 space-y-4">
        <div className="flex items-center gap-4">
          {form.profile_picture_url && (
            <img src={form.profile_picture_url} alt="" className="h-16 w-16 rounded-2xl object-cover" />
          )}
          <label className="text-sm cursor-pointer text-primary">
            Upload picture
            <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
          </label>
        </div>
        <Field label="Full Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
        <Field label="Brand Name" value={form.brand_name} onChange={(v) => setForm({ ...form, brand_name: v })} />
        <Field label="Profession" value={form.profession ?? ""} onChange={(v) => setForm({ ...form, profession: v })} />
        <div>
          <label className="text-xs text-muted-foreground">Skills</label>
          <div className="flex gap-2 mt-1 flex-wrap">
            {form.skills.map((s: string, i: number) => (
              <span key={i} className="px-2 py-1 text-xs rounded-full bg-primary/20 flex items-center gap-1">
                {s}
                <button onClick={() => setForm({ ...form, skills: form.skills.filter((_: any, j: number) => j !== i) })}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2 mt-2">
            <input value={skillInput} onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSkill())}
              placeholder="Add a skill"
              className="flex-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-sm" />
            <button onClick={addSkill} type="button" className="px-3 py-2 text-sm rounded-lg grad-primary text-white">Add</button>
          </div>
        </div>
        <Field label="Location" value={form.location ?? ""} onChange={(v) => setForm({ ...form, location: v })} />
        <Field label="Email" value={form.email ?? ""} onChange={(v) => setForm({ ...form, email: v })} />
        <Field label="Website" value={form.website ?? ""} onChange={(v) => setForm({ ...form, website: v })} />
        <Field label="GitHub" value={form.github ?? ""} onChange={(v) => setForm({ ...form, github: v })} />
        <Field label="LinkedIn" value={form.linkedin ?? ""} onChange={(v) => setForm({ ...form, linkedin: v })} />
        <div>
          <label className="text-xs text-muted-foreground">Bio / Description</label>
          <textarea value={form.bio ?? ""} onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="mt-1 w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm min-h-[200px]"
            placeholder="Write a detailed description about yourself..." />
        </div>
      </div>

      {/* ElevenLabs */}
      <div className="glass rounded-2xl p-4 md:p-6 space-y-3">
        <h2 className="font-semibold">Voice (ElevenLabs)</h2>
        <p className="text-xs text-muted-foreground">
          Used for the in-app voice call. Get a free key at elevenlabs.io — 10,000 characters/month free.
          If empty, the call uses the browser's built-in voice.
        </p>
        <Field
          label="ElevenLabs API Key"
          value={form.elevenlabs_api_key ?? ""}
          onChange={(v) => setForm({ ...form, elevenlabs_api_key: v })}
          password
        />
      </div>

      {/* Formatting */}
      <div className="glass rounded-2xl p-4 md:p-6 space-y-3">
        <h2 className="font-semibold">Response Formatting</h2>
        <p className="text-xs text-muted-foreground">
          Control which Markdown features get rendered in AI replies. Disabled features render as plain text.
        </p>
        <div className="grid sm:grid-cols-2 gap-2">
          {Object.keys(FMT_LABELS).map((k) => (
            <label key={k} className={`flex items-center gap-2 text-xs p-2 rounded-lg cursor-pointer ${
              form.formatting_config[k] ? "bg-primary/10" : "bg-muted/30"
            }`}>
              <input type="checkbox" checked={!!form.formatting_config[k]} onChange={() => toggleFmt(k)} />
              <span>{FMT_LABELS[k]}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Gallery */}
      <div className="glass rounded-2xl p-4 md:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Photo Gallery</h2>
          <label className="text-sm cursor-pointer text-primary flex items-center gap-1">
            <Plus className="h-4 w-4" /> Upload
            <input type="file" accept="image/*" multiple className="hidden" onChange={handleGalleryFiles} />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          When users ask for "your photo" or similar, the assistant sends a random photo from here.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(gallery ?? []).map((g: any) => (
            <div key={g.id} className="relative group rounded-lg overflow-hidden aspect-square">
              <img src={g.url} alt="" className="w-full h-full object-cover" />
              <button
                onClick={async () => {
                  if (!confirm("Delete photo?")) return;
                  await delGalleryFn({ data: { id: g.id } });
                  qc.invalidateQueries({ queryKey: ["admin-gallery"] });
                }}
                className="absolute top-1 right-1 h-7 w-7 rounded-full bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {(!gallery || gallery.length === 0) && (
            <div className="col-span-3 text-center text-xs text-muted-foreground py-6">No photos yet.</div>
          )}
        </div>
      </div>

      <button
        onClick={() => saveMut.mutate(form)}
        disabled={saveMut.isPending}
        className="w-full rounded-xl grad-primary text-white font-semibold py-3"
      >
        {saveMut.isPending ? "Saving..." : "Save all changes"}
      </button>
    </div>
  );
}

function Field({ label, value, onChange, password }: { label: string; value: string; onChange: (v: string) => void; password?: boolean }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <input type={password ? "password" : "text"} value={value} onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm" />
    </div>
  );
}
