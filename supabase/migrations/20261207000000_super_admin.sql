-- Super admin role. Users cannot change their own role.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin', 'super_admin'));

CREATE OR REPLACE FUNCTION public.protect_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = OLD.id AND NEW.role IS DISTINCT FROM OLD.role THEN
    NEW.role := OLD.role;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_user_role_trigger ON public.users;
CREATE TRIGGER protect_user_role_trigger
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.protect_user_role();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, name, email, avatar_url, role)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'name',
    NEW.email,
    NEW.raw_user_meta_data->>'avatar_url',
    CASE
      WHEN lower(NEW.email) = 'steven.alenga@gmail.com' THEN 'super_admin'
      ELSE 'user'
    END
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        name = COALESCE(EXCLUDED.name, public.users.name);
  RETURN NEW;
END;
$$;

UPDATE public.users
SET role = 'super_admin'
WHERE lower(email) = 'steven.alenga@gmail.com';

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'super_admin'
  );
$$;

DROP POLICY IF EXISTS "Super admins can view all locations" ON public.locations;
CREATE POLICY "Super admins can view all locations"
  ON public.locations FOR SELECT
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins can view all routes" ON public.routes;
CREATE POLICY "Super admins can view all routes"
  ON public.routes FOR SELECT
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins can view all route points" ON public.route_points;
CREATE POLICY "Super admins can view all route points"
  ON public.route_points FOR SELECT
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins can view all followers" ON public.followers;
CREATE POLICY "Super admins can view all followers"
  ON public.followers FOR SELECT
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Super admins can view all bids" ON public.bids;
CREATE POLICY "Super admins can view all bids"
  ON public.bids FOR SELECT
  USING (public.is_super_admin());
