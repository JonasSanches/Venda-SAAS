import styles from "./real-screens.module.css";

const screens = [
  { file: "painel", title: "Visão geral", text: "Acompanhe receita, resultado bruto e alertas de caixa, estoque e entregas na filial selecionada.", action: "Confira os indicadores e o gráfico dos últimos sete dias." },
  { file: "pdv", title: "Venda e pedido", text: "Busque produtos, toque para adicioná-los e confira quantidades, total e forma de pagamento antes de finalizar.", action: "Use o carrinho para revisar e ajustar cada item." },
  { file: "estoque", title: "Estoque", text: "Consulte os saldos com fotos e acompanhe os últimos movimentos dos produtos.", action: "Selecione o produto, informe a quantidade e registre o motivo de uma movimentação." },
  { file: "clientes", title: "Clientes", text: "Cadastre nome e contato e encontre as informações de clientes já registrados.", action: "Use a busca para localizar um cadastro existente." },
];

export function RealScreens({ includePizzeria = false, websitePreview = false }: { includePizzeria?: boolean; websitePreview?: boolean }) {
  const visibleScreens = includePizzeria ? [...screens, {
    file: "pizzaria", title: "Pizzaria", text: "Monte pizzas por tamanho e sabor, acrescente bordas e acompanhe os pedidos na produção.", action: "Confira a comanda e envie o pedido para a cozinha.",
  }] : screens;
  return <div className={`${styles.gallery} ${websitePreview ? styles.websitePreview : ""}`}>
    {visibleScreens.map((screen, index) => <article className={styles.card} key={screen.file}>
      <a className={styles.imageLink} href={`/telas-reais/${websitePreview && screen.file === "pdv" ? "pdv-site" : screen.file}.png`} target="_blank" rel="noreferrer" aria-label={`Abrir imagem da tela ${screen.title} em tamanho original`}>
        <img src={`/telas-reais/${websitePreview && screen.file === "pdv" ? "pdv-site" : screen.file}.png`} alt={websitePreview && screen.file === "pdv" ? "Ilustração baseada na tela de venda do Venda+, com imagens de produtos ajustadas" : `Tela real de ${screen.title} no ambiente de demonstração do Venda+`} loading="lazy" />
      </a>
      <div className={styles.copy}><small>{String(index + 1).padStart(2, "0")} · VENDA+</small><h3>{screen.title}</h3><p>{screen.text}</p><p className={styles.action}>{screen.action}</p></div>
      {websitePreview && screen.file === "pdv" && <p className={styles.imageDisclaimer}>Imagem ilustrativa baseada na tela do Venda+, com fotos ajustadas.</p>}
    </article>)}
  </div>;
}
