import { expect, test } from "bun:test";
import { coletar, proteger, abrir } from "../src/lib/copia";
const linha = { id: "os", user_id: "qa", cliente: "Ficha QA", pagamentos: [{ valor: 1250 }] };
const vazio = { linhas: [], total: 0 };
test("confere cópia com anexo e rejeita senha errada e arquivo modificado", async () => {
  const dados = await coletar("qa", async (t) =>
    t === "ordens"
      ? { linhas: [linha], total: 1 }
      : t === "entrada_comprovantes"
        ? { linhas: [{ ordem_id: "os", fotos: ["teste"] }], total: 1 }
        : vazio,
  );
  const senha = "Teste local fictício",
    copia = { dados, conta: "qa", data: new Date().toISOString() };
  const arquivo = await proteger(copia, senha);
  expect(new TextDecoder().decode(arquivo)).not.toContain("Ficha QA");
  expect(await abrir(arquivo, senha)).toEqual(copia);
  await expect(abrir(arquivo, senha + "x")).rejects.toThrow();
  arquivo[40] = arquivo[40]! ^ 1;
  await expect(abrir(arquivo, senha)).rejects.toThrow();
});
test("rejeita outra conta, duplicação, página incompleta e anexo órfão", async () => {
  await expect(coletar("outra", async () => ({ linhas: [linha], total: 1 }))).rejects.toThrow();
  await expect(coletar("qa", async () => ({ linhas: [linha], total: 2 }))).rejects.toThrow();
  await expect(coletar("qa", async () => ({ linhas: [], total: 1 }))).rejects.toThrow();
  await expect(
    coletar("qa", async (t) =>
      t === "entrada_comprovantes" ? { linhas: [{ ordem_id: "os" }], total: 1 } : vazio,
    ),
  ).rejects.toThrow();
});
