// MELHORIA: busca simples na base (a ideia do RAG, sem biblioteca nenhuma).
// O exemplo da aula mandava a base INTEIRA em todo pedido. Aqui a base é dividida
// em seções (cada "## título") e só as seções mais parecidas com a pergunta vão para a LLM.
// Resultado: menos tokens por mensagem, e a base pode crescer sem estourar o contexto.
import { readFile } from "node:fs/promises";
import { semAcento } from "./triagem.js";

const texto = await readFile(new URL("../dados/base.md", import.meta.url), "utf8");

// Cada seção vira { titulo, conteudo, palavras }
export const SECOES = texto
  .split(/^## /m)
  .slice(1) // o que vem antes do primeiro "## " é só o título do arquivo
  .map((bloco) => {
    const [titulo, ...linhas] = bloco.trim().split("\n");
    const conteudo = linhas.join("\n").trim();
    return { titulo, conteudo, palavras: new Set(palavrasDe(titulo + " " + conteudo)) };
  });

// Seção extra que combina com cada tipo da triagem: a classificação ajuda a busca.
const SECAO_DO_TIPO = {
  agendamento: "Consultas e agendamento",
  vacina: "Vacinas",
  emergencia: "Emergências e plantão 24h",
  sintoma: "Limites do atendimento virtual",
  banho_tosa: "Banho e tosa",
  preco: "Preços",
};

const SEMPRE = "Horários e contato"; // curta e útil em quase toda resposta

// Palavras com 4+ letras, sem acento, cortadas em 5 letras (um "radical" bem simples:
// "vacinas", "vacinar" e "vacinação" viram todas "vacin").
export function palavrasDe(frase) {
  return semAcento(frase.toLowerCase())
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4)
    .map((p) => p.slice(0, 5));
}

export function buscarTrechos(pergunta, tipo, quantas = 3) {
  const daPergunta = palavrasDe(pergunta);

  const pontuadas = SECOES.map((secao) => {
    let pontos = daPergunta.filter((p) => secao.palavras.has(p)).length;
    if (secao.titulo === SECAO_DO_TIPO[tipo]) pontos += 3; // bônus pela triagem
    return { secao, pontos };
  });

  const escolhidas = pontuadas
    .filter((s) => s.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, quantas)
    .map((s) => s.secao);

  const sempre = SECOES.find((s) => s.titulo === SEMPRE);
  if (sempre && !escolhidas.includes(sempre)) escolhidas.push(sempre);

  return escolhidas;
}

export function formatarTrechos(secoes) {
  return secoes.map((s) => `## ${s.titulo}\n${s.conteudo}`).join("\n\n");
}
