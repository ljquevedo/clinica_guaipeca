// Servidor HTTP sem dependências: só módulos do próprio Node (http, fs e fetch).
import http from "node:http";
import { readFile, appendFile } from "node:fs/promises";
import { classificar } from "./src/triagem.js";
import { responder, somarTokens, tokensDaSessao, LIMITE_TOKENS_SESSAO } from "./src/resposta.js";

const PORTA = process.env.PORTA ?? 3000;
const LIMITE_TEXTO = 600; // caracteres: texto grande = muitos tokens
const PLANTAO = "(53) 99999-0000";

if (!process.env.OPENROUTER_API_KEY && !process.env.LLM_URL?.includes("localhost")) {
  console.warn("Aviso: OPENROUTER_API_KEY não definida. Copie .env.example para .env.");
}

const pagina = await readFile(new URL("./public/index.html", import.meta.url));

const servidor = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(pagina);
  }

  if (req.method === "POST" && req.url === "/api/mensagem") {
    try {
      const { sessao, texto } = JSON.parse(await lerCorpo(req));
      if (!sessao || !texto?.trim()) {
        return enviarJSON(res, 400, { erro: "Envie sessao e texto." });
      }
      if (texto.length > LIMITE_TEXTO) {
        return enviarJSON(res, 400, { erro: `Mensagem acima de ${LIMITE_TEXTO} caracteres. Resuma, por favor.` });
      }
      // Orçamento de tokens: conversa que já gastou demais não chama mais a LLM.
      if (tokensDaSessao(sessao) >= LIMITE_TOKENS_SESSAO) {
        return enviarJSON(res, 429, {
          erro: `Esta conversa atingiu o limite de ${LIMITE_TOKENS_SESSAO} tokens. Clique em "Nova conversa".`,
        });
      }

      const { triagem, uso: usoTriagem } = await classificar(texto); // 1ª chamada à LLM
      somarTokens(sessao, usoTriagem);
      const { resposta, uso: usoResposta, fontes, ficha } = await responder(sessao, texto, triagem); // 2ª chamada

      const tokens = {
        mensagem: usoTriagem.entrada + usoTriagem.saida + usoResposta.entrada + usoResposta.saida,
        conversa: tokensDaSessao(sessao),
        limite: LIMITE_TOKENS_SESSAO,
      };
      const alerta = triagem.tipo === "emergencia"
        ? `EMERGÊNCIA: ligue agora para o plantão 24h ${PLANTAO} e venha para a clínica.`
        : null;

      console.log(`[atendimento] ${triagem.tipo}/${triagem.urgencia} ${triagem.especie}: ${triagem.resumo}`);
      await salvarAtendimento({ sessao, texto, triagem, tokens: tokens.mensagem });

      return enviarJSON(res, 200, { triagem, resposta, alerta, fontes, ficha, tokens });
    } catch (erro) {
      console.error(erro.message);
      return enviarJSON(res, 502, {
        erro: `Não consegui falar com a LLM agora. Tente de novo. Se for emergência, ligue ${PLANTAO}.`,
      });
    }
  }

  res.writeHead(404).end();
});

servidor.listen(PORTA, () => {
  console.log(`Clínica PetGuaipeca · atendente IA em http://localhost:${PORTA}`);
});

// MELHORIA: cada atendimento fica registrado (uma linha JSON por mensagem),
// para a recepção ver depois o que chegou e com qual urgência.
async function salvarAtendimento(registro) {
  const linha = JSON.stringify({ quando: new Date().toISOString(), ...registro });
  await appendFile(new URL("./dados/atendimentos.jsonl", import.meta.url), linha + "\n");
}

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let corpo = "";
    req.on("data", (parte) => (corpo += parte));
    req.on("end", () => ok(corpo));
    req.on("error", falha);
  });
}

function enviarJSON(res, status, objeto) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(objeto));
}
