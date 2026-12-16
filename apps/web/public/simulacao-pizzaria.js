(() => {
  const game = document.querySelector("[data-pizza-game]");
  if (!game) return;

  const scenarios = [
    {
      key: "caixa", label: "CAIXA · 01/03", title: "A fila começou a crescer",
      brief: "Seis clientes aguardam. Há uma pessoa disponível para ajudar no atendimento.",
      signals: [["vermelho", "6 na fila"], ["amarelo", "espera aumentando"], ["verde", "apoio disponível"]],
      options: [
        { text: "Chamar apoio ao caixa", good: true, message: "A equipe divide o atendimento e organiza a fila. Acompanhe o movimento para ajustar o apoio." },
        { text: "Deixar a fila sem apoio", good: false, message: "A equipe sinaliza sobrecarga e os clientes continuam aguardando. Revise a decisão." }
      ],
      goodEffect: ["CLIENTE", "ATENDIMENTO", "PEDIDO"], badEffect: ["CLIENTE", "ESPERA", "FILA"]
    },
    {
      key: "cozinha", label: "COZINHA · 02/03", title: "Uma pizza, dois sabores",
      brief: "A comanda tem dois sabores e uma observação. Existe uma vaga disponível no forno.",
      signals: [["amarelo", "conferir sabores"], ["amarelo", "há observação"], ["verde", "forno disponível"]],
      options: [
        { text: "Conferir e levar ao forno", good: true, message: "A cozinha confere a comanda, monta a pizza e acompanha o preparo no forno." },
        { text: "Assar sem conferir", good: false, message: "A equipe identifica uma possível troca de sabores. Volte à comanda antes de assar." }
      ],
      goodEffect: ["COMANDA", "MONTAGEM", "FORNO"], badEffect: ["COMANDA", "DÚVIDA", "REVISÃO"]
    },
    {
      key: "entrega", label: "EXPEDIÇÃO · 03/03", title: "Duas caixas, dois destinos",
      brief: "Os pedidos estão prontos. Um dos prazos está mais próximo e os endereços são diferentes.",
      signals: [["vermelho", "destinos diferentes"], ["amarelo", "prazo próximo"], ["verde", "caixas prontas"]],
      options: [
        { text: "Conferir caixas e destinos", good: true, message: "A equipe confere os pedidos, alinha a saída e considera o prazo antes da entrega." },
        { text: "Enviar sem conferir", good: false, message: "A equipe alerta para o risco de trocar as caixas. Confira o destino de cada pedido." }
      ],
      goodEffect: ["CAIXA", "ROTA", "DESTINO"], badEffect: ["CAIXA", "DÚVIDA", "CONFERIR"]
    }
  ];
  const el = key => game.querySelector(`[data-game-${key}]`);
  const scene = el("scene"), panel = el("panel"), area = el("area"), title = el("title"), brief = el("brief");
  const signals = el("signals"), choices = el("choices"), feedback = el("feedback"), effect = el("effect"), next = el("next");
  const hotspots = [...game.querySelectorAll("[data-game-hotspot]")];
  let current = 0, outcome = null;

  function button(text, handler, className) {
    const item = document.createElement("button");
    item.type = "button"; item.className = className; item.textContent = text;
    item.addEventListener("click", handler); return item;
  }
  function overview() {
    outcome = null;
    game.dataset.stage = "inicio"; game.dataset.outcome = "";
    panel.hidden = true; el("intro").hidden = false;
    hotspots.forEach(item => { item.hidden = false; });
  }
  function renderStage(index) {
    current = index; outcome = null;
    const scenario = scenarios[current];
    game.dataset.stage = scenario.key; game.dataset.outcome = "";
    panel.hidden = false; el("intro").hidden = true;
    hotspots.forEach(item => { item.hidden = true; });
    area.textContent = scenario.label; title.textContent = scenario.title; brief.textContent = scenario.brief;
    feedback.textContent = ""; next.hidden = true; effect.replaceChildren();
    signals.replaceChildren(...scenario.signals.map(([color, text]) => {
      const node = document.createElement("span"); node.className = `game-signal game-signal--${color}`;
      node.textContent = `${color.toUpperCase()} · ${text}`; return node;
    }));
    choices.replaceChildren(...scenario.options.map(option => button(option.text, () => decide(option), "game-action")));
    title.focus({ preventScroll: true });
  }
  function decide(option) {
    if (outcome) return;
    outcome = option.good ? "good" : "bad";
    game.dataset.outcome = outcome;
    choices.querySelectorAll("button").forEach(item => { item.disabled = true; });
    feedback.textContent = `Equipe: ${option.message}`;
    const words = option.good ? scenarios[current].goodEffect : scenarios[current].badEffect;
    effect.replaceChildren(...words.map((word, index) => {
      const token = document.createElement("span");
      token.className = "game-token"; token.style.animationDelay = `${index * .22}s`;
      token.textContent = word; return token;
    }));
    next.hidden = false;
    next.textContent = option.good ? (current === scenarios.length - 1 ? "Jogar novamente" : "Próximo setor →") : "Tentar novamente";
  }
  hotspots.forEach((item, index) => item.addEventListener("click", () => renderStage(index)));
  el("back").addEventListener("click", overview);
  next.addEventListener("click", () => {
    if (outcome === "bad") renderStage(current);
    else if (current === scenarios.length - 1) overview();
    else renderStage(current + 1);
  });
  game.hidden = false;
  overview();
})();
