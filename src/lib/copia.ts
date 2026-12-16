const encoder = new TextEncoder();
const marca = encoder.encode("RITMEIA1");
export const tabelas = [
  "ordens",
  "clientes",
  "equipamentos",
  "cobrancas",
  "fornecedores",
  "pecas_estoque",
  "movimentos_estoque",
  "despesas_oficina",
  "entrada_comprovantes",
  "entrada_complementos",
  "piloto_eventos",
  "perfil_oficina",
] as const;
export type Tabela = (typeof tabelas)[number];
type Registro = Record<string, unknown>;
export type Dados = Record<Tabela, Registro[]>;
export type Copia = { conta: string; data: string; dados: Dados };

export async function coletar(
  conta: string,
  pagina: (t: Tabela, inicio: number) => Promise<{ linhas: Registro[]; total: number }>,
) {
  const dados = {} as Dados;
  const ordens = new Set<unknown>();
  for (const t of tabelas) {
    const lista: Registro[] = [];
    const anexo = t === "entrada_comprovantes" || t === "entrada_complementos";
    const ids = new Set();
    let esperado: number | undefined;
    do {
      const { linhas, total } = await pagina(t, lista.length);
      esperado ??= total;
      if (
        total !== esperado ||
        !Number.isSafeInteger(total) ||
        lista.length + linhas.length > total ||
        (!linhas.length && lista.length < total)
      )
        throw Error("Leitura incompleta");
      for (const linha of linhas) {
        const id = t === "entrada_comprovantes" ? linha["ordem_id"] : linha["id"];
        if (typeof id !== "string" || !id || ids.has(id)) throw Error("Registro inconsistente");
        ids.add(id);
        if (anexo ? !ordens.has(linha["ordem_id"]) : linha["user_id"] !== conta)
          throw Error("Conta incorreta");
        if (t === "ordens") ordens.add(id);
        lista.push(linha);
      }
    } while (lista.length < esperado);
    dados[t] = lista;
  }
  return dados;
}

async function chave(senha: string, sal: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey("raw", encoder.encode(senha), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: 600000 },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function proteger(copia: Copia, senha: string) {
  if (senha.trim().length < 12) throw Error("Senha curta");
  const sal = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: marca },
    await chave(senha, sal),
    encoder.encode(JSON.stringify(copia)),
  );
  const pacote = new Uint8Array(36 + bytes.byteLength);
  pacote.set(marca);
  pacote.set(sal, 8);
  pacote.set(iv, 24);
  pacote.set(new Uint8Array(bytes), 36);
  return pacote;
}
export async function abrir(arquivo: Uint8Array, senha: string) {
  if (arquivo.length < 52 || !marca.every((b, i) => arquivo[i] === b))
    throw Error("Formato inválido");
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: arquivo.slice(24, 36), additionalData: marca },
    await chave(senha, arquivo.slice(8, 24)),
    arquivo.slice(36),
  );
  const copia = JSON.parse(new TextDecoder().decode(bytes)) as Copia;
  if (copia.dados && copia.dados.perfil_oficina === undefined) copia.dados.perfil_oficina = [];
  if (
    !copia.conta ||
    !Number.isFinite(Date.parse(copia.data)) ||
    !tabelas.every((t) => Array.isArray(copia.dados[t]))
  )
    throw Error("Arquivo inválido");
  return copia;
}
