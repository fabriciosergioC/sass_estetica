"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { contractWhatsAppLink } from "@/lib/access";

function clock(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  if (days > 0) {
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    return `${days}d ${hours}h`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  if (hours > 0) {
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${hours}h ${minutes}min`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Aviso do teste gratuito no topo do painel.
 *
 * A fonte da verdade é o servidor (`trialEndsAt` vem do layout): aqui só desenhamos o
 * relógio. Quando zera, manda para `/bloqueado`, que é a tela que explica a contratação.
 */
export function TrialBanner({
  endsAt,
  contactWhatsApp,
  orgName,
}: {
  endsAt: string;
  contactWhatsApp?: string | null;
  orgName?: string | null;
}) {
  const router = useRouter();
  const target = new Date(endsAt).getTime();
  // null até montar: o horário do servidor e o do navegador não batem no SSR.
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    let timer: ReturnType<typeof setInterval> | undefined;

    function stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
    }

    function tick() {
      const left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        stop();
        router.replace("/bloqueado");
      }
    }

    tick();
    if (target > Date.now()) timer = setInterval(tick, 1000);
    return stop;
  }, [target, router]);

  const expired = remaining === 0;

  return (
    <div
      className={`sticky top-0 z-30 -mx-4 mb-6 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-sm backdrop-blur lg:-mx-8 lg:px-8 print:hidden ${
        expired
          ? "border-red-500/40 bg-red-500/10 text-red-200"
          : "border-gold-500/30 bg-zinc-950/90 text-zinc-200"
      }`}
    >
      <p>
        <span className="mr-2 inline-flex items-center gap-1 font-semibold text-gold-400">
          ⏳ Teste grátis
        </span>
        {expired
          ? "Teste encerrado. Contrate o sistema para continuar."
          : remaining === null
            ? "conhecendo o sistema..."
            : `restam ${clock(remaining)} para usar sem contratar.`}
      </p>
      <a
        href={contractWhatsAppLink(contactWhatsApp, orgName)}
        target="_blank"
        rel="noreferrer"
        className="rounded-md bg-gold-500 px-3 py-1 text-xs font-semibold text-on-accent hover:bg-gold-400"
      >
        Contratar agora
      </a>
    </div>
  );
}
