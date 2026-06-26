import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getAdminProfile, saveAdminProfile, uploadProfilePicture } from "@/lib/admin.functions";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin9t9/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getAdminProfile);
  const saveFn = useServerFn(saveAdminProfile);
  const upFn = useServerFn(uploadProfilePicture);

  const { data } = useQuery({ queryKey: ["admin-profile"], queryFn: () => getFn({}) });
  const [form, setForm] = useState<any>(null);
  const [skillInput, setSkillInput] = useState("");

  useEffect(() => {
    if (data && !form) setForm({ ...data, skills: Array.isArray(data.skills) ? data.skills : [] });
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

  if (!form) return <div className="p-8 text-sm text-muted-foreground">Loading...</div>;

  function addSkill() {
    const s = skillInput.trim();
    if (!s) return;
    setForm((f: any) => ({ ...f, skills: [...f.skills, s] }));
    setSkillInput("");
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
            <input
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSkill())}
              placeholder="Add a skill"
              className="flex-1 rounded-lg bg-input/50 border border-border px-3 py-2 text-sm"
            />
            <button onClick={addSkill} type="button" className="px-3 py-2 text-sm rounded-lg grad-primary text-white">
              Add
            </button>
          </div>
        </div>
        <Field label="Location" value={form.location ?? ""} onChange={(v) => setForm({ ...form, location: v })} />
        <Field label="Email" value={form.email ?? ""} onChange={(v) => setForm({ ...form, email: v })} />
        <Field label="Website" value={form.website ?? ""} onChange={(v) => setForm({ ...form, website: v })} />
        <Field label="GitHub" value={form.github ?? ""} onChange={(v) => setForm({ ...form, github: v })} />
        <Field label="LinkedIn" value={form.linkedin ?? ""} onChange={(v) => setForm({ ...form, linkedin: v })} />
        <div>
          <label className="text-xs text-muted-foreground">Bio / Description</label>
          <textarea
            value={form.bio ?? ""}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="mt-1 w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm min-h-[200px]"
            placeholder="Write a detailed description about yourself. The AI uses this to answer questions about you."
          />
        </div>
        <button
          onClick={() => saveMut.mutate(form)}
          disabled={saveMut.isPending}
          className="w-full rounded-xl grad-primary text-white font-semibold py-2.5"
        >
          {saveMut.isPending ? "Saving..." : "Save profile"}
        </button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg bg-input/50 border border-border px-3 py-2 text-sm"
      />
    </div>
  );
}
