
-- ===== admin_profile new columns =====
ALTER TABLE public.admin_profile
  ADD COLUMN IF NOT EXISTS elevenlabs_api_key TEXT,
  ADD COLUMN IF NOT EXISTS formatting_config JSONB NOT NULL DEFAULT '{
    "enabled": true, "bold": true, "italic": true, "code": true,
    "inline_code": true, "headings": true, "bullets": true,
    "numbered": true, "copy_button": true
  }'::jsonb;

-- ===== chat_sessions: per-user AI toggle =====
ALTER TABLE public.chat_sessions
  ADD COLUMN IF NOT EXISTS ai_enabled BOOLEAN NOT NULL DEFAULT true;

-- ===== app_notifications =====
CREATE TABLE IF NOT EXISTS public.app_notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '📣',
  style TEXT NOT NULL DEFAULT 'glass',
  delay_seconds INTEGER NOT NULL DEFAULT 2,
  frequency TEXT NOT NULL DEFAULT 'every_visit',
  target_guest TEXT,
  auto_dismiss BOOLEAN NOT NULL DEFAULT false,
  auto_dismiss_seconds INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_notifications TO anon, authenticated;
GRANT ALL ON public.app_notifications TO service_role, authenticated;
ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read active notifications" ON public.app_notifications
  FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY "admin manage notifications" ON public.app_notifications
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- ===== user_profiles =====
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  guest_id TEXT NOT NULL UNIQUE,
  name TEXT,
  bio TEXT,
  avatar_url TEXT,
  age TEXT,
  location TEXT,
  interests TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO anon, authenticated;
GRANT ALL ON public.user_profiles TO service_role;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read profiles" ON public.user_profiles
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public insert profiles" ON public.user_profiles
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public update profiles" ON public.user_profiles
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ===== admin_gallery =====
CREATE TABLE IF NOT EXISTS public.admin_gallery (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_gallery TO anon, authenticated;
GRANT ALL ON public.admin_gallery TO service_role, authenticated;
ALTER TABLE public.admin_gallery ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read gallery" ON public.admin_gallery
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admin manage gallery" ON public.admin_gallery
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- ===== message_feedback =====
CREATE TABLE IF NOT EXISTS public.message_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id UUID NOT NULL,
  guest_id TEXT NOT NULL,
  is_positive BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(message_id, guest_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_feedback TO anon, authenticated;
GRANT ALL ON public.message_feedback TO service_role;
ALTER TABLE public.message_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public insert feedback" ON public.message_feedback
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "public read feedback" ON public.message_feedback
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public update own feedback" ON public.message_feedback
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ===== Realtime for notifications =====
ALTER PUBLICATION supabase_realtime ADD TABLE public.app_notifications;
