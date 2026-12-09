-- Keep a public profile when someone registers with Google or Microsoft.
-- Microsoft sends full_name. preferred_username is often the email address.

CREATE OR REPLACE FUNCTION public.profile_display_name(meta jsonb, email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    (
      SELECT candidate
      FROM (
        VALUES
          (1, NULLIF(meta->>'full_name', '')),
          (2, NULLIF(meta->>'name', '')),
          (3, NULLIF(meta->>'preferred_username', '')),
          (4, NULLIF(meta->>'given_name', ''))
      ) AS options(priority, candidate)
      WHERE candidate IS NOT NULL
        AND candidate !~* '^user$'
        AND candidate !~ '@'
      ORDER BY priority
      LIMIT 1
    ),
    NULLIF(split_part(email, '@', 1), ''),
    'Member'
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  display_name text;
BEGIN
  display_name := public.profile_display_name(NEW.raw_user_meta_data, NEW.email);
  INSERT INTO public.users (id, name, email, avatar_url, role)
  VALUES (
    NEW.id,
    display_name,
    NEW.email,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''),
      NULLIF(NEW.raw_user_meta_data->>'picture', '')
    ),
    CASE
      WHEN lower(NEW.email) = 'steven.alenga@gmail.com' THEN 'super_admin'
      ELSE 'user'
    END
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        name = CASE
          WHEN public.users.name IS NULL
            OR btrim(public.users.name) = ''
            OR public.users.name ~* '^user$'
            OR public.users.name ~ '@'
          THEN EXCLUDED.name
          ELSE public.users.name
        END,
        avatar_url = COALESCE(public.users.avatar_url, EXCLUDED.avatar_url);
  RETURN NEW;
END;
$$;
