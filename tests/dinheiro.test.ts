import { expect, test } from "bun:test";
import { lerReais, somarReais } from "../src/lib/dinheiro";
import { linkWhatsApp } from "../src/lib/whatsapp";

test("lê valores digitados à mão", () => {
  expect(lerReais("1.250")).toBe(1250);
  expect(lerReais("1.250,00")).toBe(1250);
  expect(lerReais("R$ 1250,5")).toBe(1250.5);
  expect(lerReais("12.50")).toBe(12.5);
  expect(lerReais("0")).toBe(0);
  for (const ruim of ["", "-5", "1,250.00", "0.500", "12,345", "abc"])
    expect(lerReais(ruim)).toBeNaN();
});

test("soma sem resíduo de centavos", () => {
  expect(somarReais([0.1, 0.2, -0.3])).toBe(0);
});

test("usa o número do cliente no WhatsApp quando há DDD", () => {
  expect(linkWhatsApp("(35) 90000-0000", "oi")).toBe("https://wa.me/5535900000000?text=oi");
  expect(linkWhatsApp("90000-0000", "oi")).toBe("https://wa.me/?text=oi");
});
