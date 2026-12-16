"use client";
import { useEffect, useState } from "react";
import "./queue-insights.css";

type QueueStage = { status: string; count: number; oldestCreatedAt: string | null };
const stages = [
  ["NEW", "Novos"],
  ["PREPARING", "Em preparo"],
  ["OVEN", "No forno"],
  ["READY", "Prontos"],
  ["OUT_FOR_DELIVERY", "Em entrega"],
] as const;

export function QueueInsights({ queue, summary, refreshedAt, error }: { queue: QueueStage[] | undefined; summary: { todayOrders: number; paidRevenue: number } | undefined; refreshedAt: number | null; error: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 10000);
    return () => window.clearInterval(timer);
  }, []);
  const stale = Boolean(error) || (now !== null && refreshedAt !== null && now - refreshedAt > 30000);
  const refreshLabel = refreshedAt === null ? "Aguardando dados" : `Atualizado às ${new Date(refreshedAt).toLocaleTimeString("pt-BR")}`;
  if (!queue || !summary) return <section className="queue-insights" role="status">{error ? "Não foi possível atualizar os indicadores." : "Carregando indicadores…"}</section>;
  const counts = stages.map(([status, label]) => {
    const stage = queue.find(item => item.status === status);
    return { status, label, count: stage?.count ?? 0, oldest: stage?.oldestCreatedAt ?? null };
  });
  const maximum = Math.max(0, ...counts.map(stage => stage.count));
  return <section className="queue-insights" aria-label="Concentração de pedidos por etapa">
    <div className="queue-insights__intro"><h3>Indicadores da operação</h3><p>Atualização automática a cada 10 segundos.</p><span className={stale ? "queue-insights__status queue-insights__status--stale" : "queue-insights__status"} role="status">{stale ? "Dados podem estar desatualizados · " : ""}{refreshLabel}</span></div>
    <div className="queue-insights__metrics">
      <article><span>Pedidos criados hoje</span><strong>{summary.todayOrders}</strong></article>
      <article><span>Recebido em pedidos criados hoje</span><strong>{summary.paidRevenue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong></article>
      <article><span>Pedidos abertos</span><strong>{counts.reduce((total, stage) => total + stage.count, 0)}</strong></article>
    </div>
    <h4>Onde a fila se concentra</h4>
    <p className="queue-insights__note">{maximum ? `Priorize a investigação: ${counts.filter(stage => stage.count === maximum).map(stage => stage.label).join(" e ")}.` : "Nenhum pedido aberto nas etapas acompanhadas."} A maior fila é um sinal para investigar, não a causa confirmada.</p>
    <div className="queue-insights__stages">
      {counts.map(stage => {
        const parsed = stage.oldest ? Date.parse(stage.oldest) : NaN;
        const minutes = now !== null && Number.isFinite(parsed) ? Math.max(0, Math.floor((now - parsed) / 60000)) : null;
        return <article key={stage.status} className={maximum > 0 && stage.count === maximum ? "queue-insights__stage queue-insights__stage--focus" : "queue-insights__stage"}>
          <span>{stage.label}</span><strong>{stage.count}</strong>
          <small>{minutes === null ? (stage.count ? "Idade indisponível" : "Sem pedidos") : `Mais antigo: ${minutes} min desde o pedido`}</small>
        </article>;
      })}
    </div>
    <p className="queue-insights__note">Os tempos são contados desde a criação do pedido. O sistema ainda não registra o tempo em cada etapa.</p>
  </section>;
}
