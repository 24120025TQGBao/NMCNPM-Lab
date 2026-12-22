-- Application trigger on the Supabase-managed Auth schema, for a fresh project.
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_user_profile();
