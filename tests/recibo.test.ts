import { expect, test } from "bun:test";
import { quitada, formatarCnpj } from "../src/lib/recibo";
import type { Status } from "../src/lib/oficina-store";
const ordem = (status: Status, valores: number[]) => ({
  status,
  itens: [0.1, 0.2].map((valor) => ({
    id: String(valor),
    valor,
    tipo: "Peça" as const,
    descricao: "Teste",
  })),
  pagamentos: valores.map((valor) => ({
    id: String(valor),
    valor,
    data: "2026-12-15T10:00:00Z",
    forma: "Pix" as const,
  })),
});
test("recibo exige término e quitação em qualquer sequência", () => {
  expect(quitada(ordem("Em manutenção", [0.3]))).toBe(false);
  expect(quitada(ordem("Pronta", [0.1]))).toBe(false);
  expect(quitada(ordem("Pronta", [0.1, 0.2]))).toBe(true);
  expect(quitada(ordem("Entregue", [0.3]))).toBe(true);
  expect(quitada(ordem("Entregue", []))).toBe(false);
  expect(quitada(ordem("Pronta", [0.31]))).toBe(false);
  expect(quitada({ status: "Pronta", itens: [], pagamentos: [] })).toBe(false);
});
test("valida dígitos do CNPJ antes de imprimir", () => {
  expect(formatarCnpj("11222333000181")).toBe("11.222.333/0001-81");
  expect(formatarCnpj("11.222.333/0001-82")).toBeNull();
  expect(formatarCnpj("00000000000000")).toBeNull();
  expect(formatarCnpj("12.ABC.345/01DE-35")).toBe("12.ABC.345/01DE-35");
});
