function runtimeEnv(name: string) {
  const env = process.env as Record<string, string | undefined>;
  return env[name] ?? "";
}

export function supabaseUrl() {
  return (
    runtimeEnv("SUPABASE_URL") ||
    runtimeEnv(["NEXT", "PUBLIC", "SUPABASE", "URL"].join("_"))
  );
}

export function supabaseAnonKey() {
  return (
    runtimeEnv("SUPABASE_ANON_KEY") ||
    runtimeEnv(["NEXT", "PUBLIC", "SUPABASE", "ANON", "KEY"].join("_"))
  );
}

export function supabaseServiceKey() {
  return runtimeEnv("SUPABASE_SERVICE_ROLE_KEY");
}

export function supabaseServerKey() {
  return supabaseServiceKey() || supabaseAnonKey();
}

export function isSupabaseConfigured() {
  return Boolean(supabaseUrl() && supabaseServerKey());
}
