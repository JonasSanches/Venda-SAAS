"use client";

import { useEffect } from "react";
import styles from "./system-intro.module.css";

export function SystemIntro({ onFinish }: { onFinish: () => void }) {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const audio = new Audio("/vendamais-intro-test.mp3");
    audio.volume = 0.3;
    audio.playbackRate = 1.12;
    audio.preservesPitch = false;
    if (!reducedMotion) void audio.play().catch(() => {});
    let keepPlaying = false;
    const timer = window.setTimeout(() => {
      keepPlaying = true;
      onFinish();
    }, reducedMotion ? 100 : 2200);
    return () => {
      window.clearTimeout(timer);
      if (!keepPlaying) { audio.pause(); audio.currentTime = 0; }
    };
  }, [onFinish]);

  return <div className={styles.intro} role="status" aria-label="Abrindo Venda+">
    <div className={styles.glow} />
    <div className={styles.mark}><img src="/vendamais-simbolo.png" alt="" /><div className={styles.word}>Venda<span>+</span></div></div>
    <button type="button" className={styles.skip} onClick={onFinish}>Pular abertura</button>
  </div>;
}
