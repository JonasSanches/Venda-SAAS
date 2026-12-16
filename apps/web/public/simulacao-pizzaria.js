(() => {
  const root = document.querySelector("[data-pizza-game]");
  if (!root) return;
  const scenarios = [
    {
      area: "01 · CAIXA E ATENDIMENTO",
      title: "Clientes aguardam no caixa",
      context: "Na simulação, 6 clientes aguardam atendimento e a fila está crescendo. Há outro atendente disponível. O que você faz?",
      signals: [["vermelho", "Fila", "6 clientes"], ["amarelo", "Atendimento", "fila crescendo"], ["verde", "Equipe", "apoio disponível"]],
      choices: [
        { label: "Chamar apoio e organizar a ordem dos atendimentos", correct: true, reaction: "O time divide o atendimento e mantém a ordem dos clientes. A fila fica visível para acompanhar a situação." },
        { label: "Ignorar a fila e enviar mais trabalho à cozinha", correct: false, reaction: "A equipe percebe que os clientes continuam esperando no caixa. Volte e use o apoio disponível." },
        { label: "Atender apenas os últimos clientes da fila", correct: false, reaction: "Quem chegou primeiro continua esperando e o time perde a ordem do atendimento. Volte e reorganize a fila." }
      ]
    },
    {
      area: "02 · COZINHA E FORNO",
      title: "Hora de montar e assar",
      context: "Uma pizza de dois sabores está na comanda, com observação de preparo. Há uma vaga no forno. O que fazer?",
      signals: [["amarelo", "Comanda", "conferir sabores"], ["amarelo", "Observação", "verificar preparo"], ["verde", "Forno", "vaga disponível"]],
      choices: [
        { label: "Montar qualquer sabor e colocar no forno", correct: false, reaction: "A equipe identifica que a pizza não corresponde à comanda. Volte e confira os sabores e a observação." },
        { label: "Conferir a comanda, montar a pizza e acompanhar o forno", correct: true, reaction: "A cozinha confirma os sabores e a observação antes de assar, acompanhando a etapa do pedido." },
        { label: "Marcar como pronta sem assar", correct: false, reaction: "A expedição receberia uma informação incorreta. Volte, monte a pizza e acompanhe o preparo." }
      ]
    },
    {
      area: "03 · EXPEDIÇÃO E ENTREGA",
      title: "Duas entregas estão prontas",
      context: "Na simulação, há dois pedidos com destinos diferentes; um tem prazo de entrega mais próximo. Como organizar a saída?",
      signals: [["amarelo", "Prazo", "uma entrega mais próxima"], ["vermelho", "Destino", "endereços diferentes"], ["verde", "Expedição", "pedidos prontos"]],
      choices: [
        { label: "Conferir pedido, endereço e prazo; alinhar a saída", correct: true, reaction: "A equipe de entrega recebe cada pedido conferido e alinhado ao destino e ao prazo informado." },
        { label: "Entregar qualquer caixa no primeiro endereço", correct: false, reaction: "A equipe percebe o risco de trocar os pedidos. Volte e confira cada caixa com seu destino." },
        { label: "Enviar primeiro o pedido de prazo mais distante sem checar", correct: false, reaction: "O pedido com prazo mais próximo continua esperando. Volte e alinhe as saídas com os entregadores." }
      ]
    }
  ];
  let step = 0;
  let locked = false;
  const find = key => root.querySelector(`[data-game-${key}]`);
  const area = find("area"), title = find("title"), context = find("context");
  const signals = find("signals"), choices = find("choices"), feedback = find("feedback"), next = find("next"), progress = find("progress");
  const hotspots = [...root.querySelectorAll("[data-game-hotspot]")];
  function paint() {
    locked = false;
    root.className = "game-shell";
    const scenario = scenarios[step];
    area.textContent = scenario.area;
    title.textContent = scenario.title;
    context.textContent = scenario.context;
    progress.textContent = `${String(step + 1).padStart(2, "0")} / 03`;
    feedback.textContent = "";
    feedback.className = "game-feedback";
    next.hidden = true;
    signals.replaceChildren(...scenario.signals.map(([color, label, value]) => {
      const item = document.createElement("div");
      item.className = `game-signal game-signal--${color}`;
      const dot = document.createElement("span"); dot.className = "game-signal__dot"; dot.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      const name = document.createElement("strong"); name.textContent = label;
      const detail = document.createElement("small"); detail.textContent = `${color.toUpperCase()} · ${value}`;
      text.append(name, detail); item.append(dot, text); return item;
    }));
    choices.replaceChildren(...scenario.choices.map(choice => {
      const button = document.createElement("button");
      button.type = "button"; button.className = "game-choice"; button.textContent = choice.label;
      button.addEventListener("click", () => {
        if (locked) return;
        feedback.textContent = (choice.correct ? "Equipe: " : "Equipe sinaliza atenção: ") + choice.reaction;
        feedback.className = `game-feedback ${choice.correct ? "is-good" : "is-warning"}`;
        root.className = `game-shell ${choice.correct ? "game-shell--good" : "game-shell--warning"}`;
        if (choice.correct) {
          locked = true; choices.querySelectorAll("button").forEach(item => { item.disabled = true; });
          next.hidden = false; next.textContent = step === scenarios.length - 1 ? "Jogar novamente" : "Próxima situação";
        }
      });
      return button;
    }));
    hotspots.forEach((button, index) => {
      button.setAttribute("aria-pressed", index === step ? "true" : "false");
    });
  }
  hotspots.forEach((button, index) => button.addEventListener("click", () => { step = index; paint(); title.focus(); }));
  next.addEventListener("click", () => { step = (step + 1) % scenarios.length; paint(); title.focus(); });
  root.hidden = false;
  paint();
})();
