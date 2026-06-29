import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const ProfileInput = z.object({
  guestId: z.string().min(3).max(64),
  name: z.string().max(50).optional().nullable(),
  bio: z.string().max(1000).optional().nullable(),
  avatar_url: z.string().max(2000).optional().nullable(),
  age: z.string().max(8).optional().nullable(),
  location: z.string().max(120).optional().nullable(),
  interests: z.array(z.string().max(40)).max(20).optional().default([]),
});

export const getUserProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ guestId: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin
      .from("user_profiles")
      .select("*")
      .eq("guest_id", data.guestId)
      .maybeSingle();
    return p;
  });

export const saveUserProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => ProfileInput.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { guestId, ...rest } = data;
    const payload = {
      guest_id: guestId,
      ...rest,
      updated_at: new Date().toISOString(),
    };
    const { data: existing } = await supabaseAdmin
      .from("user_profiles")
      .select("id")
      .eq("guest_id", guestId)
      .maybeSingle();
    if (existing) {
      const { error } = await supabaseAdmin
        .from("user_profiles")
        .update(payload)
        .eq("guest_id", guestId);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("user_profiles").insert(payload);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const uploadUserAvatar = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        guestId: z.string().min(3),
        filename: z.string(),
        dataUrl: z.string().startsWith("data:"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const m = data.dataUrl.match(/^data:([^;]+);base64,(.*)$/);
    if (!m) throw new Error("Invalid data url");
    const contentType = m[1];
    const buf = Buffer.from(m[2], "base64");
    const ext = contentType.split("/")[1] ?? "png";
    const safeId = data.guestId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const path = `users/${safeId}.${ext}`;
    const { error } = await supabaseAdmin.storage
      .from("profile-pictures")
      .upload(path, buf, { contentType, upsert: true });
    if (error) throw new Error(error.message);
    const { data: pub } = supabaseAdmin.storage.from("profile-pictures").getPublicUrl(path);
    return { url: `${pub.publicUrl}?t=${Date.now()}` };
  });

export const submitFeedback = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        messageId: z.string().uuid(),
        guestId: z.string().min(3),
        isPositive: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("message_feedback").upsert(
      {
        message_id: data.messageId,
        guest_id: data.guestId,
        is_positive: data.isPositive,
      },
      { onConflict: "message_id,guest_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
