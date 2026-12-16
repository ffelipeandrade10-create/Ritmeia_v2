// Falha antes de publicar se frontend e servidor não apontarem para a oficina.
const env = process.env;
const url = "https://nensbgjklbbaqdomtlan.supabase.co";
if (
  env.VITE_SUPABASE_URL !== url ||
  env.SUPABASE_URL !== url ||
  !/^sb_publishable_[a-zA-Z0-9_-]{20,}$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "") ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY !== env.SUPABASE_PUBLISHABLE_KEY ||
  env.RITMEIA_NETLIFY !== "1" ||
  Object.keys(env).some(
    (k) =>
      k.startsWith("VITE_") && !["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"].includes(k),
  )
) {
  throw Error("Publicação interrompida. Confira o projeto da oficina e a chave publicável.");
}
