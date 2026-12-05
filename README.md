# PetGuaipeca · atendente virtual de clínica veterinária com LLM

Trabalho final de Fundamentos de IA. Atendente de uma clínica veterinária (fictícia) que recebe mensagens livres de tutores de cães e gatos. Cada mensagem passa por duas etapas:

1. **Triagem** (`src/triagem.js`): a LLM devolve JSON com `tipo`, `urgencia`, `especie`, `nome_pet` e `resumo`. Temperatura 0, validação campo a campo e uma regra de emergência que não depende da LLM.
2. **Resposta** (`src/resposta.js`): a LLM responde usando só os trechos da base (`dados/base.md`) que a busca (`src/base.js`) achou para a pergunta, com memória por conversa e limite de tokens.

Partiu do bootstrap da aula 2 (suporte do laboratório). O que mudou e por quê está em [EXPLICACAO.md](EXPLICACAO.md).

## Rodar

Requer Node 22.15 ou superior. Nenhum `npm install` é necessário. Os scripts usam `--use-system-ca`, que faz o Node confiar nos certificados instalados no Windows/sistema. Isso resolve o erro `SELF_SIGNED_CERT_IN_CHAIN` em redes com antivírus ou proxy que inspeciona HTTPS.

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

## Requisitos do trabalho e onde estão

| Requisito | Onde |
|---|---|
| Classificar o texto em JSON com validação | `src/triagem.js` (`classificar`, `validar`, regra de emergência) |
| Responder só com a base própria, sem inventar | `dados/base.md`, `src/base.js`, regras em `src/resposta.js` |
| Memória da conversa | histórico e lista de animais por sessão em `src/resposta.js` |
| Controle de tokens | limite de texto, janela de 6 trocas, orçamento por conversa e medidor na tela (`server.js`, `src/resposta.js`, `public/index.html`) |
| Interface web | `public/index.html` |
| Adaptado ao domínio | campos `tipo`/`urgencia`/`especie`/`nome_pet`, prompts da clínica, interface e `testes.js` |
| Melhorias em relação ao exemplo | busca de trechos na base (RAG simples), regra de emergência sem LLM, tokens na tela, memória de vários animais, registro de atendimentos, nova tentativa quando o JSON vem inválido |

A explicação completa do código está em [EXPLICACAO.md](EXPLICACAO.md).

## Segurança da chave

O `.env` (com a `OPENROUTER_API_KEY`) está no `.gitignore` e não vai para o repositório. Só o `.env.example`, sem chave, é publicado.
