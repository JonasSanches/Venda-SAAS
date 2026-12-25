"use client";

import { useEffect } from "react";
import styles from "./system-intro.module.css";

export function SystemIntro({ onFinish }: { onFinish: () => void }) {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(onFinish, reducedMotion ? 100 : 2200);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return <div className={styles.intro} role="status" aria-label="Abrindo Venda+">
    <div className={styles.glow} />
    <div className={styles.mark}><img src="/vendamais-simbolo.png" alt="" /><div className={styles.word}>Venda<span>+</span></div></div>
    <button type="button" className={styles.skip} onClick={onFinish}>Pular abertura</button>
  </div>;
}
