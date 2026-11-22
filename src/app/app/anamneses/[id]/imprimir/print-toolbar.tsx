"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";

export function PrintToolbar({ anamnesisId, title }: { anamnesisId: string; title: string }) {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);

  return (
    <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-2 py-4 print:hidden">
      <Link href={`/app/anamneses/${anamnesisId}`} className="text-sm text-zinc-400 hover:text-zinc-200">
        ← Voltar para a ficha
      </Link>
      <div className="flex items-center gap-2">
        <span className="hidden text-xs text-zinc-500 sm:inline">
          Na janela de impressão, escolha “Salvar como PDF”.
        </span>
        <Button onClick={() => window.print()}>Imprimir / Salvar PDF</Button>
      </div>
    </div>
  );
}
