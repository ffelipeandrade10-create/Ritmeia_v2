import { test, expect } from "bun:test";
import { unzipSync, strFromU8 } from "fflate";
import { planilha } from "../src/lib/planilha";
import { diaLocal, resumo, extrato, intervaloMes } from "../src/lib/caixa";
import type { Ordem } from "../src/lib/oficina-store";

test("estorno de madrugada cai no dia da oficina e preserva o recebimento original", () => {
  const os = {
    pagamentos: [],
    estornos: [
      {
        valor: 1200,
        forma: "Pix",
        data: "2026-12-01T12:00:00Z",
        quando: "2026-12-03T02:59:59Z",
        motivo: "correção",
      },
    ],
  } as unknown as Ordem;
  const lista = extrato([os]);
  expect(lista.map((p) => diaLocal(p.data))).toEqual(["2026-12-01", "2026-12-02"]);
  expect(resumo(lista).Pix).toBe(0);
  expect(resumo(lista.slice(1)).Pix).toBe(-1200);
  expect(diaLocal("2026-12-03T03:00:00Z")).toBe("2026-12-03");
});
test("sete dias de caixa com centavos, três meios de pagamento e saldo diário", () => {
  for (let dia = 1; dia <= 7; dia++) {
    const data = "2026-12-0" + dia + "T13:00:00Z";
    const lista = [0.1, 0.2, 9.9, 1250].map((valor, i) => ({
      id: String(i),
      valor,
      data,
      forma: (["Pix", "Pix", "Cartão", "Dinheiro"] as const)[i]!,
    }));
    expect(resumo(lista)).toEqual({ Pix: 0.3, Cartão: 9.9, Dinheiro: 1250, movimentos: 4 });
  }
});
test("Excel mantém telefones como texto, valores numéricos e fórmulas inertes", () => {
  const dados = planilha({
    Clientes: [
      ["Nome", "Telefone", "Total"],
      ["=A1 & <teste>", "035", 12.5],
    ],
  });
  const arq = unzipSync(dados);
  const s = strFromU8(arq["xl/worksheets/sheet1.xml"]!);
  expect(s).toContain("=A1 &amp; &lt;teste&gt;");
  expect(s).toContain(">035</t>");
  expect(s).toContain("<v>12.5</v>");
  expect(s).not.toContain("<f>");
});

import { filtroDeBuscaOrdem } from "../src/lib/busca-ordem";
test("busca combina palavras, número curto e telefone", () => {
  const o = {
    numero: "OS-0042",
    cliente: "João da Silva",
    telefone: "35999991234",
    tipoMaquina: "Roçadeira",
    marca: "Stihl",
  } as Ordem;
  for (const termo of ["os 42", "OS-42", "roca joao", "silva stihl", "(35) 99999-1234"])
    expect(filtroDeBuscaOrdem(termo)(o)).toBe(true);
  expect(filtroDeBuscaOrdem("os 43")(o)).toBe(false);
});

test("virada de mês em São Paulo separa saída e estorno, sem alterar a data civil", () => {
  const dez = intervaloMes("2026-12"),
    jan = intervaloMes("2027-01");
  expect(dez.fim.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  expect(dez.fim.getTime()).toBe(jan.inicio.getTime());
  expect(dez.proximo).toBe("2027-01-01");
  expect(diaLocal("2027-01-01T01:30:00Z")).toBe("2026-12-31");
  const movs = [
    { data: new Date("2027-01-01T02:59:59.999Z"), valor: 42 },
    { data: new Date("2027-01-01T03:00:00Z"), valor: -42 },
  ];
  expect(
    [dez, jan].map((m) =>
      movs.filter((x) => x.data >= m.inicio && x.data < m.fim).map((x) => x.valor),
    ),
  ).toEqual([[42], [-42]]);
});
