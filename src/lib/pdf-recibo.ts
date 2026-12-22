import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import qrcode from "qrcode-generator";
import { textoGarantia } from "./recibo";
import type { Ordem } from "./oficina-store";
export type Registro = { numero: string; chave: string; emitido: string; valor: number };
export type PerfilRecibo = {
  nome: string;
  cnpj: string;
  local: string;
  endereco: string;
  contato: string;
  logo: string;
};
export function qrRecibo(url: string) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return qr;
}
export async function montarPdf(o: Ordem, p: PerfilRecibo, r: Registro, url: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Recibo " + r.numero);
  pdf.setAuthor(p.nome);
  const normal = await pdf.embedFont(StandardFonts.Helvetica),
    negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const permitidos = new Set(normal.getCharacterSet());
  const tinta = rgb(0.07, 0.19, 0.21),
    verde = rgb(0.02, 0.38, 0.31),
    cinza = rgb(0.32, 0.4, 0.42),
    linha = rgb(0.84, 0.89, 0.89);
  const moeda = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dia = (s: string) =>
    new Date(s).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const limpar = (s: string) =>
    Array.from(s.normalize().replace(/\s+/g, " ").trim())
      .map((c) => (permitidos.has(c.codePointAt(0)!) ? c : "?"))
      .join("");
  let pagina = pdf.addPage([595, 842]),
    y = 780;
  function texto(
    s: string,
    x: number,
    altura: number,
    t = 11,
    forte = false,
    cor = tinta,
    direita = false,
  ) {
    const font = forte ? negrito : normal,
      txt = limpar(s);
    pagina.drawText(txt, {
      x: direita ? x - font.widthOfTextAtSize(txt, t) : x,
      y: altura,
      font,
      size: t,
      color: cor,
    });
  }
  function traco() {
    pagina.drawLine({ start: { x: 42, y }, end: { x: 553, y }, thickness: 1, color: linha });
    y -= 22;
  }
  function topo() {
    pagina.drawRectangle({ x: 0, y: 831, width: 595, height: 11, color: verde });
    texto("Recibo de pagamento", 42, 782, 22, true);
    texto(r.numero, 553, 784, 12, true, verde, true);
    texto("SEM VALOR FISCAL", 42, 760, 9, true, cinza);
    texto("Emissão em " + dia(r.emitido), 553, 760, 10, false, cinza, true);
    y = 743;
    traco();
  }
  function reservar(h: number) {
    if (y - h < 60) {
      pagina = pdf.addPage([595, 842]);
      topo();
    }
  }
  function bloco(s: string, x = 42, largura = 510, t = 11, forte = false, valor = "") {
    let resto = limpar(s);
    const f = forte ? negrito : normal;
    while (resto) {
      let n = Math.min(200, resto.length);
      while (n > 1 && f.widthOfTextAtSize(resto.slice(0, n), t) > largura) n--;
      if (n < resto.length && resto.lastIndexOf(" ", n) > 0) n = resto.lastIndexOf(" ", n);
      reservar(t + 6);
      texto(resto.slice(0, n), x, y, t, forte);
      if (valor) texto(valor, 553, y, 11, true, tinta, true);
      valor = "";
      resto = resto.slice(n).trim();
      y -= t + 6;
    }
  }
  topo();
  let x = 42;
  const inicio = y;
  if (p.logo) {
    const logo = await pdf.embedJpg(p.logo);
    const tam = logo.scaleToFit(64, 64);
    pagina.drawImage(logo, { x, y: y + 10 - tam.height, ...tam });
    x += 78;
  }
  bloco(p.nome, x, 553 - x, 15, true);
  for (const item of [
    p.cnpj ? "CNPJ " + p.cnpj : "",
    p.endereco,
    [p.local, p.contato].filter(Boolean).join(" · "),
  ])
    bloco(item, x, 553 - x, 10);
  y = Math.min(y, inicio - 62) - 8;
  traco();
  bloco("Recebemos de " + o.cliente + " a quantia de " + moeda(r.valor) + ".", 42, 510, 12, true);
  bloco([o.numero, o.tipoMaquina, o.marca, o.modelo].filter(Boolean).join(" · "));
  y -= 10;
  for (const [rotulo, linhas] of [
    ["SERVIÇOS E PEÇAS", o.itens.map((i) => [i.tipo + " · " + i.descricao, moeda(i.valor)])],
    ["PAGAMENTOS", o.pagamentos.map((v) => [dia(v.data) + " · " + v.forma, moeda(v.valor)])],
  ] as const) {
    reservar(50);
    texto(rotulo, 42, y, 10, true, verde);
    y -= 18;
    for (const [descricao, valor] of linhas) bloco(descricao!, 42, 365, 11, false, valor);
    y -= 10;
  }
  reservar(65);
  pagina.drawRectangle({ x: 42, y: y - 18, width: 511, height: 44, color: tinta });
  texto("Total pago", 55, y, 13, true, rgb(1, 1, 1));
  texto(moeda(r.valor), 540, y, 16, true, rgb(1, 1, 1), true);
  y -= 46;
  bloco(textoGarantia(o) || "Garantia adicional não informada nesta ordem.");
  reservar(158);
  y -= 8;
  traco();
  const qr = qrRecibo(url),
    n = qr.getModuleCount(),
    u = 100 / (n + 8);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (qr.isDark(i, j))
        pagina.drawRectangle({
          x: 42 + (j + 4) * u,
          y: y + 12 - (i + 5) * u,
          width: u + 0.02,
          height: u + 0.02,
          color: rgb(0, 0, 0),
        });
  texto("Confira o recibo no Ritmeia", 160, y - 10, 13, true, verde);
  texto("Leia o QR Code e compare número, oficina, data e valor.", 160, y - 31, 10);
  texto("Este recibo não substitui a nota fiscal.", 160, y - 51, 10, true);
  pdf.getPages().forEach((pag, i) => {
    pagina = pag;
    texto("Ritmeia  /  " + o.numero + "  /  Sem valor fiscal", 42, 31, 9, false, cinza);
    texto(i + 1 + " / " + pdf.getPageCount(), 553, 31, 9, false, cinza, true);
  });
  return pdf.save();
}
