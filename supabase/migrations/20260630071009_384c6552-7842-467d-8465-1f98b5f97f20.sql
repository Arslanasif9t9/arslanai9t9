
-- Fix 7: track gallery photo file size for storage usage display
ALTER TABLE public.admin_gallery ADD COLUMN IF NOT EXISTS size_bytes integer;

-- Fix 1: rewrite existing stored URLs to use the new public image proxy
-- (bucket can't be made public per workspace policy, so we serve via /api/public/img/*)
UPDATE public.admin_profile
SET profile_picture_url = regexp_replace(profile_picture_url, '^https?://[^/]+/storage/v1/object/(public/)?profile-pictures/', '/api/public/img/')
WHERE profile_picture_url ~ '^https?://[^/]+/storage/v1/object/(public/)?profile-pictures/';

UPDATE public.admin_gallery
SET url = regexp_replace(url, '^https?://[^/]+/storage/v1/object/(public/)?profile-pictures/', '/api/public/img/')
WHERE url ~ '^https?://[^/]+/storage/v1/object/(public/)?profile-pictures/';

UPDATE public.user_profiles
SET avatar_url = regexp_replace(avatar_url, '^https?://[^/]+/storage/v1/object/(public/)?profile-pictures/', '/api/public/img/')
WHERE avatar_url ~ '^https?://[^/]+/storage/v1/object/(public/)?profile-pictures/';
