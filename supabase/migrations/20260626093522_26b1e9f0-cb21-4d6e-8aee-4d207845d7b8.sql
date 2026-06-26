
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;

-- Tighten session insert/update to be less open: allow anon insert (creating own session) and update last_active only
DROP POLICY IF EXISTS "public insert sessions" ON public.chat_sessions;
CREATE POLICY "public insert sessions" ON public.chat_sessions FOR INSERT TO anon, authenticated WITH CHECK (is_blocked = false);

-- Storage policies for profile-pictures bucket
CREATE POLICY "public read profile pics" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'profile-pictures');
CREATE POLICY "admin upload profile pics" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'profile-pictures' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin update profile pics" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'profile-pictures' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin delete profile pics" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'profile-pictures' AND public.has_role(auth.uid(),'admin'));
