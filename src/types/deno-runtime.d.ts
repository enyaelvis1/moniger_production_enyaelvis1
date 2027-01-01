declare const Deno: {
  env: {
    get: (name: string) => string | undefined;
  };
};

declare module "https://esm.sh/@supabase/supabase-js@2.57.4" {
  export function createClient(...args: unknown[]): import("@supabase/supabase-js").SupabaseClient;
}
