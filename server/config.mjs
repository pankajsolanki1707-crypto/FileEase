export const project = "https://bdpitmqnfzocymxsprvm.supabase.co";

// Accept Vercel's linked Supabase resource or explicit server settings.
// Never mix credentials from a different linked resource with this project.
export function settings(env) {
  const linked = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  if (linked && linked !== project)
    return { ...env, DATABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "" };
  return {
    ...env,
    DATABASE_URL: env.DATABASE_URL || (linked && env.POSTGRES_URL),
    SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY ||
      (linked && env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  };
}
