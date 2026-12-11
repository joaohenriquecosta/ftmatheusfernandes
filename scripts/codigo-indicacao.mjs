// Gera códigos de indicação de 4 caracteres (ex.: TN5T), sem letras/números
// que se confundem (0/O, 1/I/L). Uso: node scripts/codigo-indicacao.mjs [quantidade]
// Depois, adicionar em CODIGOS_INDICACAO (models/turma.ts) e anotar a pessoa no repo privado.
import { randomInt } from "node:crypto";
const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ", NUMS = "23456789", TODOS = LETRAS + NUMS;
const um = () => {
  for (;;) {
    const c = Array.from({ length: 4 }, () => TODOS[randomInt(TODOS.length)]).join("");
    if (/[A-Z]/.test(c) && /\d/.test(c)) return c;
  }
};
for (let i = 0; i < Number(process.argv[2] ?? 1); i++) console.log(um());
