"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card, EmptyState, Input } from "@/components/ui";
import { toast } from "@/components/toast";
import { formatPhone } from "@/lib/format";
import { STATUS_META } from "@/modules/anamnesis/catalog";

type Row = {
  id: string;
  status: string;
  version: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  professionalName: string | null;
  completedAt: string | null;
  updatedAt: string;
  pendingAlerts: number;
  hasEvaluationAlert: boolean;
};

const FILTERS = [
  { value: "", label: "Todas" },
  { value: "NOT_STARTED", label: "Não preenchidas" },
  { value: "IN_PROGRESS", label: "Em preenchimento" },
  { value: "PENDING_REVIEW", label: "Pendente de avaliação" },
  { value: "PENDING_SIGNATURE", label: "Aguardando assinatura" },
  { value: "NEEDS_REVIEW", label: "Revisão necessária" },
  { value: "COMPLETE", label: "Completas" },
];

export default function AnamnesesPage() {
  // Lido no efeito (e não com useSearchParams) para a página não exigir Suspense no build.
  const [customerId, setCustomerId] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [canViewClinical, setCanViewClinical] = useState(false);
  const [canWrite, setCanWrite] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ pageSize: "60" });
      if (q.trim()) params.set("q", q.trim());
      if (status) params.set("status", status);
      if (customerId) params.set("customerId", customerId);
      const res = await fetch(`/api/anamneses?${params}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível carregar as anamneses.", "error");
        return;
      }
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setCanViewClinical(Boolean(data.canViewClinical));
      setCanWrite(Boolean(data.canWrite));
    } catch {
      toast("Não foi possível carregar as anamneses.", "error");
    } finally {
      setLoading(false);
    }
  }, [q, status, customerId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCustomerId(params.get("customerId") ?? "");
    setAppointmentId(params.get("appointmentId") ?? "");
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Anamnese</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {total > 0 ? `${total} ficha(s) registrada(s).` : "Nenhuma ficha registrada ainda."}{" "}
            {!canViewClinical && "Seu perfil vê apenas o status das fichas."}
          </p>
        </div>
        {canWrite && (
          <Link
            href={
              customerId
                ? `/app/anamneses/novo?customerId=${customerId}${appointmentId ? `&appointmentId=${appointmentId}` : ""}`
                : "/app/anamneses/novo"
            }
          >
            <Button>
              <span aria-hidden className="text-base leading-none">＋</span>
              Nova anamnese
            </Button>
          </Link>
        )}
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por cliente, telefone ou CPF..."
          className="sm:max-w-xs"
        />
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setStatus(f.value)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                status === f.value
                  ? "border-gold-500/60 bg-gold-500/10 text-gold-300"
                  : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-zinc-900" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="🩺"
          title={q || status ? "Nenhuma ficha encontrada" : "Nenhuma anamnese ainda"}
          description={
            q || status
              ? "Tente outra busca ou filtro."
              : "Abra a ficha de uma cliente para registrar o histórico de saúde e a avaliação."
          }
          action={
            canWrite && !q && !status ? (
              <Link href="/app/anamneses/novo">
                <Button>Iniciar primeira anamnese</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const meta = STATUS_META[item.status] ?? STATUS_META.NOT_STARTED;
            const card = (
              <Card className="animate-fade-up flex flex-wrap items-center gap-3 p-4 transition-colors hover:border-gold-500/40">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-500/10 text-sm font-semibold text-gold-400">
                  {item.customerName.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-medium">{item.customerName}</h3>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {item.version > 1 && <Badge tone="neutral">v{item.version}</Badge>}
                    {item.hasEvaluationAlert && <Badge tone="red">alerta para avaliação</Badge>}
                    {!item.hasEvaluationAlert && item.pendingAlerts > 0 && (
                      <Badge tone="amber">{item.pendingAlerts} alerta(s)</Badge>
                    )}
                  </div>
                  <p className="text-sm text-zinc-500">
                    {formatPhone(item.customerPhone)}
                    {item.professionalName ? ` · ${item.professionalName}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs text-zinc-500">
                  <p>Atualizada em {new Date(item.updatedAt).toLocaleDateString("pt-BR")}</p>
                  {item.completedAt && <p>Concluída em {new Date(item.completedAt).toLocaleDateString("pt-BR")}</p>}
                </div>
              </Card>
            );

            return canViewClinical ? (
              <Link key={item.id} href={`/app/anamneses/${item.id}`} className="block">
                {card}
              </Link>
            ) : (
              <div key={item.id}>{card}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
