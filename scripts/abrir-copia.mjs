// Node 24. A senha entra pela entrada padrão, nunca por argumento.
import { readFile, writeFile } from "node:fs/promises";
import { abrir } from "../src/lib/copia.ts";
const [entrada, saida] = process.argv.slice(2);
if (!entrada || !saida || process.stdin.isTTY)
  throw Error("Use o procedimento de recuperação em docs/FASE13.md");
let senha = "";
process.stdin.setEncoding("utf8");
for await (const parte of process.stdin) senha += parte;
const copia = await abrir(await readFile(entrada), senha.replace(/\r?\n$/, ""));
await writeFile(saida, JSON.stringify(copia), { flag: "wx", mode: 0o600 });
console.log("Arquivo criado. Ordens recuperadas:", copia.dados.ordens.length);
