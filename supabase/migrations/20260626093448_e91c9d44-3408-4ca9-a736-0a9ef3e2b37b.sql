
-- Roles
CREATE TYPE public.app_role AS ENUM ('admin');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- Admin profile (singleton)
CREATE TABLE public.admin_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Arslan Ahmed',
  brand_name text NOT NULL DEFAULT 'arslan9t9',
  profession text DEFAULT 'Web Developer',
  skills jsonb NOT NULL DEFAULT '["React","React Native","Next.js","PHP","Laravel","Node.js","TypeScript"]'::jsonb,
  bio text DEFAULT '',
  location text DEFAULT '',
  email text DEFAULT '',
  website text DEFAULT '',
  github text DEFAULT '',
  linkedin text DEFAULT '',
  profile_picture_url text DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_profile TO anon, authenticated;
GRANT ALL ON public.admin_profile TO service_role;
ALTER TABLE public.admin_profile ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read profile" ON public.admin_profile FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admin manage profile" ON public.admin_profile FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.admin_profile (bio) VALUES ('Full-stack web developer building modern web and mobile experiences with React, Next.js, Laravel, and Node.js.');

-- API providers
CREATE TABLE public.api_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  provider_type text NOT NULL,
  api_key text NOT NULL,
  model_name text NOT NULL,
  endpoint_url text NOT NULL,
  priority_order int NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  last_used_at timestamptz,
  last_status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.api_providers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_providers TO authenticated;
ALTER TABLE public.api_providers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin manage providers" ON public.api_providers FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- Chat sessions
CREATE TABLE public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id text NOT NULL UNIQUE,
  is_blocked boolean NOT NULL DEFAULT false,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_active timestamptz NOT NULL DEFAULT now(),
  total_messages int NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE ON public.chat_sessions TO anon, authenticated;
GRANT ALL ON public.chat_sessions TO service_role;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read sessions" ON public.chat_sessions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public insert sessions" ON public.chat_sessions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "admin update sessions" ON public.chat_sessions FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- Messages
CREATE TYPE public.message_role AS ENUM ('user','assistant','admin');
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  role public.message_role NOT NULL,
  content text NOT NULL,
  provider_used text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_session_created_idx ON public.messages(session_id, created_at);
GRANT SELECT, INSERT ON public.messages TO anon, authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read messages" ON public.messages FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public insert messages" ON public.messages FOR INSERT TO anon, authenticated WITH CHECK (role = 'user');
CREATE POLICY "admin all messages" ON public.messages FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_sessions;
