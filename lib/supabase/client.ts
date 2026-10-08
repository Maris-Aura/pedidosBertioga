import { createBrowserClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./config";

export { isSupabaseConfigured };

export function createClient() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase não configurado.");
  }

  return createBrowserClient(supabaseUrl(), supabaseAnonKey());
}
