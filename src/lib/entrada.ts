import { supabase } from "@/integrations/supabase/client";

export type Anexos = { acessorios: string; fotos: string[] };

export async function fotoDeEntrada(arquivo: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(arquivo.type) ||
    arquivo.size > 12 * 1024 * 1024
  )
    throw new Error("Escolha uma foto JPG, PNG ou WebP de até 12 MB.");
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 960 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * escala));
    canvas.height = Math.max(1, Math.round(img.height * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a foto.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const qualidade of [0.78, 0.55, 0.35]) {
      const jpeg = canvas.toDataURL("image/jpeg", qualidade);
      if (jpeg.startsWith("data:image/jpeg;base64,") && jpeg.length <= 330000) return jpeg;
    }
    throw new Error("Foto muito grande. Tente uma imagem menor.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function lerEntrada(id: string): Promise<Anexos | null> {
  const { data, error } = await supabase
    .from("entrada_comprovantes")
    .select("acessorios,fotos")
    .eq("ordem_id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar o comprovante.");
  return data;
}

export async function salvarEntrada(id: string, anexos: Anexos) {
  if (!anexos.acessorios && !anexos.fotos.length) return;
  const { error } = await supabase.from("entrada_comprovantes").insert({ ordem_id: id, ...anexos });
  if (!error) return;
  if (error.code === "23505") {
    const salvo = await lerEntrada(id);
    if (
      salvo &&
      salvo.acessorios === anexos.acessorios &&
      JSON.stringify(salvo.fotos) === JSON.stringify(anexos.fotos)
    )
      return;
  }
  throw new Error(
    "A OS foi criada, mas os anexos não foram confirmados. Mantenha este rascunho e tente salvar novamente.",
  );
}
