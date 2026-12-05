// Etapa 2: a LLM como ATENDENTE, presa aos trechos da base que a busca encontrou.
import { chamarLLM } from "./llm.js";
import { buscarTrechos, formatarTrechos } from "./base.js";

const REGRAS = `Você é a atendente virtual da Clínica PetGuaipeca e conversa com tutores de cães e gatos.
Use APENAS as informações da BASE abaixo.
Se a resposta não estiver na base, diga que não tem essa informação e oriente o tutor a falar com a recepção pelo WhatsApp (53) 3222-1010. Não invente valores, horários nem procedimentos.
Nunca faça diagnóstico, nunca indique remédio nem dose: isso só o veterinário faz em consulta.
Se a mensagem for uma emergência, a PRIMEIRA frase manda ligar para o plantão (53) 99999-0000 e vir à clínica.
Os nomes da FICHA são dos ANIMAIS, nunca do tutor: não cumprimente o tutor com o nome do animal. Use SOMENTE o nome do "animal desta mensagem" da FICHA. Se ele não tiver nome, não chame o animal por nome nenhum (nunca use o nome de outro animal do tutor). Responda em português, com no máximo 4 frases.`;

export const RESPOSTA_PADRAO =
  "Desculpe, não consegui responder agora. Tente de novo em instantes ou fale com a recepção pelo WhatsApp (53) 3222-1010. Em emergência, ligue para o plantão (53) 99999-0000.";

// Memória: a LLM não lembra de nada. Para cada sessão guardamos:
// - historico: as últimas trocas (user/assistant), reenviadas a cada pedido
// - animais: a lista de animais do tutor (nome e espécie) que já apareceram na conversa
// - tokens: total gasto na conversa, para o limite por sessão
const sessoes = new Map();
const MAX_TROCAS = 6; // janela: só as últimas 6 perguntas e respostas
export const LIMITE_TOKENS_SESSAO = 15_000; // MELHORIA: orçamento de tokens por conversa

function pegarSessao(id) {
  if (!sessoes.has(id)) {
    sessoes.set(id, { historico: [], animais: [], tokens: 0 });
  }
  return sessoes.get(id);
}

export function tokensDaSessao(id) {
  return pegarSessao(id).tokens;
}

export function somarTokens(id, uso) {
  pegarSessao(id).tokens += uso.entrada + uso.saida;
}

export async function responder(id, texto, triagem) {
  const sessao = pegarSessao(id);

  // Memória estruturada: descobre de qual animal ESTA mensagem fala.
  const atual = identificarAnimal(sessao.animais, triagem);

  // Busca só os trechos relevantes da base para ESTA pergunta.
  const trechos = buscarTrechos(texto, triagem.tipo);

  // O system é montado a cada pedido, porque os trechos mudam conforme a pergunta.
  const sistema = `${REGRAS}

### FICHA
animais do tutor: ${sessao.animais.map(descrever).join("; ") || "nenhum informado"}
animal desta mensagem: ${atual ? descrever(atual) : "não identificado"}

### BASE
${formatarTrechos(trechos)}`;

  const pergunta = {
    role: "user",
    content: `[tipo: ${triagem.tipo}, urgência: ${triagem.urgencia}]\n${texto}`,
  };

  // Alguns modelos gratuitos devolvem a resposta VAZIA (gastam tudo raciocinando).
  // Tentamos de novo uma vez; se ainda vier vazia, usamos uma mensagem padrão.
  const uso = { entrada: 0, saida: 0 };
  let resposta = "";
  for (let tentativa = 1; tentativa <= 2 && !resposta; tentativa++) {
    const r = await chamarLLM(
      [{ role: "system", content: sistema }, ...sessao.historico, pergunta],
      { temperatura: 0.3, maxTokens: 2000 } // temperatura baixa: resposta fiel à base; limite folgado para modelos que "pensam" antes
    );
    uso.entrada += r.uso.entrada;
    uso.saida += r.uso.saida;
    resposta = r.texto.trim();
    if (!resposta) console.warn(`[resposta] veio vazia na tentativa ${tentativa}`);
  }
  if (!resposta) resposta = RESPOSTA_PADRAO;

  sessao.historico.push(pergunta, { role: "assistant", content: resposta });
  // Conversa longa = mais tokens por pedido. Descartamos as trocas mais antigas.
  while (sessao.historico.length > MAX_TROCAS * 2) {
    sessao.historico.splice(0, 2);
  }

  somarTokens(id, uso);
  return { resposta, uso, fontes: trechos.map((t) => t.titulo), ficha: { animais: [...sessao.animais], atual } };
}

function descrever(animal) {
  return `${animal.nome ?? "sem nome"} (${animal.especie})`;
}

// Um tutor pode ter mais de um animal ("meu gato Tom" e depois "meu cão").
// Guardamos uma LISTA e decidimos de qual animal a mensagem fala, para nunca
// dar o nome de um animal ao outro. Função pura (sem LLM): dá para testar offline.
// Devolve o animal da mensagem (ou null) e atualiza a lista recebida.
export function identificarAnimal(animais, triagem) {
  const nome = triagem.nome_pet;
  const especie = triagem.especie;

  // 1) Veio nome: procura pelo nome; se não existe, é um animal novo.
  if (nome) {
    let animal = animais.find((a) => a.nome?.toLowerCase() === nome.toLowerCase());
    // Já havia um animal dessa espécie ainda sem nome? Então o nome é dele.
    if (!animal && especie !== "nao_informada") {
      animal = animais.find((a) => a.nome === null && a.especie === especie);
      if (animal) animal.nome = nome;
    }
    if (!animal) {
      animal = { nome, especie };
      animais.push(animal);
    } else if (especie !== "nao_informada") {
      animal.especie = especie;
    }
    return animal;
  }

  // 2) Veio só a espécie: se há exatamente um animal dessa espécie, é ele.
  if (especie !== "nao_informada") {
    const mesmaEspecie = animais.filter((a) => a.especie === especie);
    if (mesmaEspecie.length === 1) return mesmaEspecie[0];
    if (mesmaEspecie.length === 0) {
      const novo = { nome: null, especie }; // animal novo, ainda sem nome
      animais.push(novo);
      return novo;
    }
    return { nome: null, especie }; // dois ou mais da mesma espécie: não chuta o nome
  }

  // 3) Nem nome nem espécie ("ele está melhor?"): só assume se o tutor tem um animal só.
  return animais.length === 1 ? animais[0] : null;
}
