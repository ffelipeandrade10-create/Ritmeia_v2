import { zipSync, strToU8 } from "fflate";
type Linha = (string | number | undefined)[];
const xml = (s: string) =>
  s
    .replace(/[^\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, " ")
    .slice(0, 32767)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function planilha(abas: Record<string, Linha[]>) {
  const base = "http://schemas.openxmlformats.org/";
  const doc = base + "officeDocument/2006/relationships";
  const ns = base + "spreadsheetml/2006/main";
  const arq: Record<string, Uint8Array> = {};
  const gravar = (nome: string, s: string) =>
    (arq[nome] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s));
  const rels = (s: string) =>
    '<Relationships xmlns="' + base + 'package/2006/relationships">' + s + "</Relationships>";
  const tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  let folhas = "",
    rel = "",
    tipos = "";
  Object.entries(abas).forEach(([titulo, linhas], i) => {
    const n = i + 1;
    const path = "worksheets/sheet" + n + ".xml";
    folhas += '<sheet name="' + xml(titulo) + '" sheetId="' + n + '" r:id="rId' + n + '"/>';
    rel += '<Relationship Id="rId' + n + '" Type="' + doc + '/worksheet" Target="' + path + '"/>';
    tipos += '<Override PartName="/xl/' + path + '" ContentType="' + tipo + 'worksheet+xml"/>';
    // Texto em células inline, inclusive nomes iniciados por =, + ou @.
    const dados = linhas
      .map(
        (linha, k) =>
          '<row r="' +
          (k + 1) +
          '">' +
          linha
            .map((v, j) => {
              const cel = '<c r="' + String.fromCharCode(65 + j) + (k + 1) + '"';
              return typeof v === "number" && Number.isFinite(v)
                ? cel + "><v>" + v + "</v></c>"
                : cel +
                    ' t="inlineStr"><is><t xml:space="preserve">' +
                    xml(String(v ?? "")) +
                    "</t></is></c>";
            })
            .join("") +
          "</row>",
      )
      .join("");
    gravar(
      "xl/" + path,
      '<worksheet xmlns="' +
        ns +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="' +
        linhaTamanho(linhas) +
        '" width="22" customWidth="1"/></cols><sheetData>' +
        dados +
        '</sheetData><autoFilter ref="A1:' +
        String.fromCharCode(64 + linhaTamanho(linhas)) +
        linhas.length +
        '"/></worksheet>',
    );
  });
  gravar(
    "[Content_Types].xml",
    '<Types xmlns="' +
      base +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      tipo +
      'sheet.main+xml"/>' +
      tipos +
      "</Types>",
  );
  gravar(
    "_rels/.rels",
    rels('<Relationship Id="rId1" Type="' + doc + '/officeDocument" Target="xl/workbook.xml"/>'),
  );
  gravar(
    "xl/workbook.xml",
    '<workbook xmlns="' + ns + '" xmlns:r="' + doc + '"><sheets>' + folhas + "</sheets></workbook>",
  );
  gravar("xl/_rels/workbook.xml.rels", rels(rel));
  return zipSync(arq);
}
function linhaTamanho(linhas: Linha[]) {
  return linhas[0]?.length ?? 1;
}
