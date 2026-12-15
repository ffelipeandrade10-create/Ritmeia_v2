/** Abre a conversa do cliente quando o telefone tem DDD; senão deixa escolher o contato. */
export function linkWhatsApp(telefone: string | undefined, texto: string) {
  const d = (telefone ?? "").replace(/\D/g, "");
  const numero =
    d.length === 10 || d.length === 11
      ? "55" + d
      : (d.length === 12 || d.length === 13) && d.startsWith("55")
        ? d
        : "";
  return "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto);
}
