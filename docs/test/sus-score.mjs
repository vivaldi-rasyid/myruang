// node sus-score.mjs responses.csv   — tiap baris: 10 nilai 1–5 dipisah koma (tanpa header)
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/).filter(Boolean).map((l) => l.split(',').map(Number));
const scores = rows.map((r) => {
  if (r.length !== 10 || r.some((v) => !(v >= 1 && v <= 5))) throw new Error(`baris tidak valid: ${r}`);
  return r.reduce((s, v, i) => s + (i % 2 === 0 ? v - 1 : 5 - v), 0) * 2.5;
});
const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
console.log({ responden: scores.length, skor: scores, rataRata: Math.round(mean * 10) / 10, targetNFRU01: 80, lulus: mean >= 80 && scores.length >= 5 });
