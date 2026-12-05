# PetGuaipeca · atendente virtual de clínica veterinária com LLM

Trabalho final de Fundamentos de IA. Atendente de uma clínica veterinária (fictícia) que recebe mensagens livres de tutores de cães e gatos. Cada mensagem passa por duas etapas:

1. **Triagem** (`src/triagem.js`): a LLM devolve JSON com `tipo`, `urgencia`, `especie`, `nome_pet` e `resumo`. Temperatura 0, validação campo a campo e uma regra de emergência que não depende da LLM.
2. **Resposta** (`src/resposta.js`): a LLM responde usando só os trechos da base (`dados/base.md`) que a busca (`src/base.js`) achou para a pergunta, com memória por conversa e limite de tokens.

Partiu do bootstrap da aula 2 (suporte do laboratório). O que mudou e por quê está em [EXPLICACAO.md](EXPLICACAO.md).

## Rodar

Requer Node 20.6 ou superior. Nenhum `npm install` é necessário.

```bash
cp .env.example .env      # no Windows: copy .env.example .env
# edite .env e coloque a OPENROUTER_API_KEY
npm start                 # abre em http://localhost:3000
npm run teste:offline     # testes que não usam a LLM (grátis)
npm run teste             # todos os testes, incluindo triagem e respostas com a LLM
```

## Usar o Ollama (sem internet, sem chave)

No `.env`:

```
LLM_MODELO=llama3.2
LLM_URL=http://localhost:11434/v1/chat/completions
```

## Estrutura

```
server.js          rotas: GET / e POST /api/mensagem; limite de texto e de tokens; registro
src/llm.js         chamarLLM(): fetch para a API, nova tentativa no 429, devolve texto + tokens
src/triagem.js     classificar(), validar() e a regra de emergência
src/base.js        divide a base em seções e busca as mais parecidas com a pergunta
src/resposta.js    responder(): prompt com os trechos, lista de animais do tutor e memória por sessão
dados/base.md      base de conhecimento da clínica
public/index.html  chat com etiquetas, alerta de emergência, fontes e medidor de tokens
testes.js          casos de teste (offline e com a LLM)
```
