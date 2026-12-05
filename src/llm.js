// Única função que conversa com a LLM. O resto do app só chama chamarLLM().
// Funciona com OpenRouter e com Ollama, porque os dois aceitam o formato da OpenAI.
const URL = process.env.LLM_URL ?? "https://openrouter.ai/api/v1/chat/completions";
const MODELO = process.env.LLM_MODELO ?? "openrouter/free";
const CHAVE = process.env.OPENROUTER_API_KEY ?? "";

// Devolve { texto, uso } — o uso de tokens volta para quem chamou,
// assim o servidor pode somar e mostrar na interface (melhoria em relação ao exemplo).
export async function chamarLLM(mensagens, { temperatura = 0.7, maxTokens = 400 } = {}) {
  const pedido = {
    model: MODELO,
    messages: mensagens,
    temperature: temperatura,
    max_tokens: maxTokens,
  };
  // Modelos gratuitos "pensantes" (reasoning) gastam tokens raciocinando antes da resposta
  // e às vezes esgotam o max_tokens sem entregar nada. No OpenRouter pedimos o mínimo
  // de raciocínio ("low"). O Ollama não conhece esse campo, por isso só vai para o OpenRouter.
  if (URL.includes("openrouter")) {
    pedido.reasoning = { effort: "low" };
  }
  const corpo = JSON.stringify(pedido);

  // Modelos gratuitos às vezes respondem 429 (muitos pedidos). Tentamos de novo uma vez.
  let r;
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    r = await fetch(URL, {
      method: "POST",
      headers: { "Authorization": `Bearer ${CHAVE}`, "Content-Type": "application/json" },
      body: corpo,
      signal: AbortSignal.timeout(60_000), // não deixa o usuário esperando para sempre
    });
    if (r.status !== 429 || tentativa === 2) break;
    console.warn("[llm] 429: limite do modelo gratuito, tentando de novo em 3s...");
    await new Promise((ok) => setTimeout(ok, 3000));
  }

  if (!r.ok) {
    throw new Error(`LLM respondeu ${r.status}: ${await r.text()}`);
  }

  const dados = await r.json();
  const uso = {
    entrada: dados.usage?.prompt_tokens ?? 0,
    saida: dados.usage?.completion_tokens ?? 0,
  };
  console.log(`[tokens] entrada ${uso.entrada} | saída ${uso.saida} | modelo ${dados.model ?? MODELO}`);

  // finish_reason "length" = a resposta foi CORTADA pelo max_tokens.
  if (dados.choices?.[0]?.finish_reason === "length") {
    console.warn("[llm] resposta cortada pelo limite de tokens (max_tokens)");
  }

  return { texto: dados.choices?.[0]?.message?.content ?? "", uso };
}
