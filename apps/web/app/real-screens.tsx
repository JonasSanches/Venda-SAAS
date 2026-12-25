"use client";

import { useRef, useState } from "react";
import styles from "./real-screens.module.css";

const screens = [
  { file: "painel", title: "Visão geral", text: "Acompanhe receita, resultado bruto e alertas de caixa, estoque e entregas na filial selecionada.", action: "Confira os indicadores e o gráfico dos últimos sete dias." },
  { file: "pdv", title: "Venda e pedido", text: "Busque produtos, toque para adicioná-los e confira quantidades, total e forma de pagamento antes de finalizar.", action: "Use o carrinho para revisar e ajustar cada item." },
  { file: "estoque", title: "Estoque", text: "Consulte os saldos com fotos e acompanhe os últimos movimentos dos produtos.", action: "Selecione o produto, informe a quantidade e registre o motivo de uma movimentação." },
  { file: "clientes", title: "Clientes", text: "Cadastre nome e contato e encontre as informações de clientes já registrados.", action: "Use a busca para localizar um cadastro existente." },
];

export function RealScreens({ includePizzeria = false, websitePreview = false }: { includePizzeria?: boolean; websitePreview?: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const visibleScreens = includePizzeria ? [...screens, {
    file: "pizzaria", title: "Pizzaria", text: "Monte pizzas por tamanho e sabor, acrescente bordas e acompanhe os pedidos na produção.", action: "Confira a comanda e envie o pedido para a cozinha.",
  }] : screens;
  const imagePath = (file: string) => `/telas-reais/${websitePreview && file === "pdv" ? "pdv-site" : file}.png`;
  const openScreen = (index: number) => { setSelected(index); setZoomed(false); dialogRef.current?.showModal(); };
  const changeScreen = (step: number) => { setSelected((index) => (index + step + visibleScreens.length) % visibleScreens.length); setZoomed(false); };
  const current = visibleScreens[selected];
  return <div className={`${styles.gallery} ${websitePreview ? styles.websitePreview : ""}`}>
    {visibleScreens.map((screen, index) => <article className={styles.card} key={screen.file}>
      {websitePreview ? <button type="button" className={styles.imageLink} onClick={() => openScreen(index)} aria-label={`Ampliar tela ${screen.title}`} aria-haspopup="dialog">
        <img src={imagePath(screen.file)} alt={screen.file === "pdv" ? "Ilustração baseada na tela de venda do Venda+, com imagens de produtos ajustadas" : `Tela real de ${screen.title} no ambiente de demonstração do Venda+`} loading="lazy" />
        <span className={styles.viewHint} aria-hidden="true">⌕ &nbsp; Ampliar tela</span>
      </button> : <a className={styles.imageLink} href={imagePath(screen.file)} target="_blank" rel="noreferrer" aria-label={`Abrir imagem da tela ${screen.title} em tamanho original`}>
        <img src={imagePath(screen.file)} alt={`Tela real de ${screen.title} no ambiente de demonstração do Venda+`} loading="lazy" />
      </a>}
      <div className={styles.copy}><small>{String(index + 1).padStart(2, "0")} · VENDA+</small><h3>{screen.title}</h3><p>{screen.text}</p><p className={styles.action}>{screen.action}</p></div>
      {websitePreview && screen.file === "pdv" && <p className={styles.imageDisclaimer}>Imagem ilustrativa baseada na tela do Venda+, com fotos ajustadas.</p>}
    </article>)}
    {websitePreview && <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="screen-dialog-title" onClick={(event) => { if (event.target === dialogRef.current) dialogRef.current?.close(); }}>
      <div className={styles.dialogContent}>
        <header className={styles.dialogHeader}>
          <div><small>TELAS DO VENDA+ · {String(selected + 1).padStart(2, "0")} / {String(visibleScreens.length).padStart(2, "0")}</small><h2 id="screen-dialog-title">{current.title}</h2></div>
          <button type="button" className={styles.closeButton} onClick={() => dialogRef.current?.close()} aria-label="Fechar visualização"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </header>
        <div className={`${styles.imageViewport} ${zoomed ? styles.zoomed : ""}`} tabIndex={zoomed ? 0 : undefined} aria-label={zoomed ? "Imagem ampliada; role para ver os detalhes" : undefined}>
          <img src={imagePath(current.file)} alt={`Tela de ${current.title} no ambiente de demonstração`} />
        </div>
        <div className={styles.dialogDetails}><div><p>{current.text}</p><strong>{current.action}</strong>{current.file === "pdv" && <small>Imagem ilustrativa baseada na tela do Venda+, com fotos ajustadas.</small>}</div>
          <div className={styles.dialogControls}><button type="button" onClick={() => changeScreen(-1)} aria-label="Tela anterior">← <span>Anterior</span></button><button type="button" onClick={() => setZoomed(!zoomed)} aria-pressed={zoomed}>{zoomed ? "Reduzir" : "Ampliar detalhes"}</button><button type="button" onClick={() => changeScreen(1)} aria-label="Próxima tela"><span>Próxima</span> →</button></div>
        </div>
      </div>
    </dialog>}
  </div>;
}
