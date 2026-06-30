import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error || !data) throw new Error("Forbidden");
}

// Public: check if any admin exists
export const checkAdminExists = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  return { exists: (count ?? 0) > 0 };
});

export const bootstrapAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().email(), password: z.string().min(8) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if ((count ?? 0) > 0) throw new Error("Admin already exists");

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });
    if (error || !created.user) throw new Error(error?.message ?? "Failed to create user");
    const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({
      user_id: created.user.id,
      role: "admin",
    });
    if (roleErr) throw new Error(roleErr.message);
    return { ok: true };
  });

export const adminStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const [{ count: convos }, { count: messages }, { count: actives }, { data: lastProvider }] =
      await Promise.all([
        supabaseAdmin.from("chat_sessions").select("id", { count: "exact", head: true }).gte("last_active", since),
        supabaseAdmin.from("messages").select("id", { count: "exact", head: true }).gte("created_at", since),
        supabaseAdmin.from("chat_sessions").select("id", { count: "exact", head: true }).gte("last_active", since),
        supabaseAdmin.from("api_providers").select("display_name").eq("is_active", true).order("priority_order", { ascending: true }).limit(1).maybeSingle(),
      ]);
    const { data: recent } = await supabaseAdmin
      .from("messages")
      .select("id, role, content, created_at, session_id, chat_sessions(guest_id)")
      .order("created_at", { ascending: false })
      .limit(5);
    const { data: feedback } = await supabaseAdmin.from("message_feedback").select("is_positive");
    const fbList = (feedback ?? []) as { is_positive: boolean }[];
    const up = fbList.filter((f) => f.is_positive).length;
    const down = fbList.length - up;
    return {
      conversations: convos ?? 0,
      messages: messages ?? 0,
      activeUsers: actives ?? 0,
      activeProvider: lastProvider?.display_name ?? "—",
      recent: recent ?? [],
      feedback: { up, down, total: fbList.length },
    };
  });

export const listSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("chat_sessions").select("*").order("last_active", { ascending: false }).limit(200);
    return { sessions: data ?? [] };
  });

export const loadSessionFull = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ sessionId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: session }, { data: messages }] = await Promise.all([
      supabaseAdmin.from("chat_sessions").select("*").eq("id", data.sessionId).single(),
      supabaseAdmin.from("messages").select("*").eq("session_id", data.sessionId).order("created_at", { ascending: true }),
    ]);
    return { session, messages: messages ?? [] };
  });

export const sendAdminReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ sessionId: z.string().uuid(), content: z.string().min(1).max(8000) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error } = await supabaseAdmin
      .from("messages")
      .insert({ session_id: data.sessionId, role: "admin", content: data.content })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("chat_sessions").update({ last_active: new Date().toISOString() }).eq("id", data.sessionId);
    return { ok: true, id: inserted?.id };
  });

export const setBlocked = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ sessionId: z.string().uuid(), blocked: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("chat_sessions").update({ is_blocked: data.blocked }).eq("id", data.sessionId);
    return { ok: true };
  });

export const setSessionAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ sessionId: z.string().uuid(), enabled: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("chat_sessions").update({ ai_enabled: data.enabled }).eq("id", data.sessionId);
    return { ok: true };
  });

// Admin profile
export const getAdminProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("admin_profile").select("*").limit(1).single();
    return data;
  });

export const saveAdminProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        name: z.string().min(1),
        brand_name: z.string().min(1),
        profession: z.string().optional().nullable(),
        skills: z.array(z.string()),
        bio: z.string().optional().nullable(),
        location: z.string().optional().nullable(),
        email: z.string().optional().nullable(),
        website: z.string().optional().nullable(),
        github: z.string().optional().nullable(),
        linkedin: z.string().optional().nullable(),
        profile_picture_url: z.string().optional().nullable(),
        elevenlabs_api_key: z.string().optional().nullable(),
        formatting_config: z.record(z.string(), z.any()).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, ...rest } = data;
    const { error } = await supabaseAdmin
      .from("admin_profile")
      .update({ ...rest, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin only: get ElevenLabs key for voice calls
export const getElevenLabsKey = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("admin_profile").select("elevenlabs_api_key").limit(1).single();
  return { key: (data as any)?.elevenlabs_api_key ?? null };
});

// Public: get formatting config + profile pic
export const getPublicSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("admin_profile")
    .select("formatting_config, profile_picture_url")
    .limit(1)
    .single();
  return data;
});

// Providers CRUD
export const listProviders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("api_providers").select("*").order("priority_order", { ascending: true });
    return (data ?? []).map((p) => ({ ...p, api_key_preview: `••••${p.api_key.slice(-4)}`, api_key: undefined }));
  });

const ProviderInput = z.object({
  display_name: z.string().min(1),
  provider_type: z.enum(["gemini", "groq", "nvidia", "openai", "custom"]),
  api_key: z.string().min(4),
  model_name: z.string().min(1),
  endpoint_url: z.string().url(),
  priority_order: z.number().int().min(1).max(999),
  is_active: z.boolean(),
});

export const createProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ProviderInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("api_providers").insert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).merge(ProviderInput.partial()).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, ...rest } = data;
    const update = { ...rest } as typeof rest;
    if (!update.api_key) delete update.api_key;
    const { error } = await supabaseAdmin.from("api_providers").update(update).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("api_providers").delete().eq("id", data.id);
    return { ok: true };
  });

export const testProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("api_providers").select("*").eq("id", data.id).single();
    if (!p) throw new Error("Not found");
    try {
      let text = "";
      if (p.provider_type === "gemini") {
        const url = `${p.endpoint_url.replace("{model}", p.model_name)}?key=${p.api_key}`;
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Hello" }] }] }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        text = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      } else {
        const r = await fetch(p.endpoint_url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.api_key}` },
          body: JSON.stringify({ model: p.model_name, messages: [{ role: "user", content: "Hello" }] }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
        text = j.choices?.[0]?.message?.content ?? "";
      }
      await supabaseAdmin.from("api_providers").update({ last_status: "ok", last_used_at: new Date().toISOString() }).eq("id", p.id);
      return { ok: true, sample: text.slice(0, 200) };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "error";
      await supabaseAdmin.from("api_providers").update({ last_status: `fail: ${msg.slice(0, 80)}` }).eq("id", p.id);
      return { ok: false, error: msg };
    }
  });

export const uploadProfilePicture = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ filename: z.string(), dataUrl: z.string().startsWith("data:") }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const m = data.dataUrl.match(/^data:([^;]+);base64,(.*)$/);
    if (!m) throw new Error("Invalid data url");
    const contentType = m[1];
    const buf = Buffer.from(m[2], "base64");
    const ext = contentType.split("/")[1] ?? "png";
    const path = `admin/${Date.now()}.${ext}`;
    const { error } = await supabaseAdmin.storage.from("profile-pictures").upload(path, buf, { contentType, upsert: true });
    if (error) throw new Error(error.message);
    return { url: `/api/public/img/${path}` };
  });

// ============= NOTIFICATIONS =============
const NotifInput = z.object({
  title: z.string().min(1).max(120),
  message: z.string().min(1).max(1000),
  icon: z.string().max(8).default("📣"),
  style: z.enum(["glass", "purple", "amber", "red"]).default("glass"),
  delay_seconds: z.number().int().min(0).max(30).default(2),
  frequency: z.enum(["every_visit", "once_session", "once_ever", "once_day"]).default("every_visit"),
  target_guest: z.string().optional().nullable(),
  auto_dismiss: z.boolean().default(false),
  auto_dismiss_seconds: z.number().int().min(2).max(60).default(5),
  is_active: z.boolean().default(true),
});

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("app_notifications").select("*").order("created_at", { ascending: false });
    return data ?? [];
  });

export const createNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => NotifInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("app_notifications").insert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).merge(NotifInput.partial()).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, ...rest } = data;
    const { error } = await supabaseAdmin
      .from("app_notifications")
      .update({ ...rest, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("app_notifications").delete().eq("id", data.id);
    return { ok: true };
  });

// ============= GALLERY =============
export const listGallery = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("admin_gallery").select("*").order("created_at", { ascending: false });
    return data ?? [];
  });

export const uploadGalleryPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ filename: z.string(), dataUrl: z.string().startsWith("data:") }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const m = data.dataUrl.match(/^data:([^;]+);base64,(.*)$/);
    if (!m) throw new Error("Invalid data url");
    const contentType = m[1];
    const buf = Buffer.from(m[2], "base64");
    const ext = contentType.split("/")[1] ?? "png";
    const path = `gallery/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await supabaseAdmin.storage.from("profile-pictures").upload(path, buf, { contentType, upsert: true });
    if (error) throw new Error(error.message);
    const url = `/api/public/img/${path}`;
    const { error: insErr } = await supabaseAdmin.from("admin_gallery").insert({ url, size_bytes: buf.length } as never);
    if (insErr) throw new Error(insErr.message);
    return { url };
  });

export const galleryStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("admin_gallery").select("size_bytes");
    const rows = (data ?? []) as { size_bytes: number | null }[];
    const total = rows.reduce((s, r) => s + (r.size_bytes ?? 0), 0);
    return { count: rows.length, totalBytes: total };
  });

// ============= FEEDBACK =============
export const listFeedback = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: feedback } = await supabaseAdmin
      .from("message_feedback")
      .select("*, messages(content, session_id), chat_sessions(guest_id)")
      .order("created_at", { ascending: false })
      .limit(200);
    const { count: positiveCount } = await supabaseAdmin
      .from("message_feedback").select("*", { count: "exact", head: true }).eq("is_positive", true);
    const { count: negativeCount } = await supabaseAdmin
      .from("message_feedback").select("*", { count: "exact", head: true }).eq("is_positive", false);
    return {
      feedback: feedback ?? [],
      positiveCount: positiveCount ?? 0,
      negativeCount: negativeCount ?? 0,
    };
  });

export const deleteGalleryPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("admin_gallery").delete().eq("id", data.id);
    return { ok: true };
  });
