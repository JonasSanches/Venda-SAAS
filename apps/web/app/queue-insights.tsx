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

export function QueueInsights({ queue }: { queue: QueueStage[] | undefined }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, []);
  if (!queue) return null;
  const counts = stages.map(([status, label]) => {
    const stage = queue.find(item => item.status === status);
    return { status, label, count: stage?.count ?? 0, oldest: stage?.oldestCreatedAt ?? null };
  });
  const maximum = Math.max(0, ...counts.map(stage => stage.count));
  return <section className="queue-insights" aria-label="Concentração de pedidos por etapa">
    <div className="queue-insights__intro"><h3>Onde a fila se concentra</h3><p>A maior fila indica onde investigar; não identifica a causa do gargalo.</p></div>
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
