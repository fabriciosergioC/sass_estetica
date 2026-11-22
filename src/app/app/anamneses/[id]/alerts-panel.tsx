"use client";

import { useState } from "react";
import { Button, Select, Textarea } from "@/components/ui";
import { toast } from "@/components/toast";
import { ALERT_META, DECISION_OPTIONS } from "@/modules/anamnesis/catalog";
import type { AnamnesisAlertDTO } from "@/modules/anamnesis/client-types";

const LEVEL_ORDER: Record<string, number> = { EVALUATION: 0, ATTENTION: 1, INFO: 2 };

const LEVEL_BORDER: Record<string, string> = {
  EVALUATION: "border-red-500/40 bg-red-500/[0.06]",
  ATTENTION: "border-amber-500/40 bg-amber-500/[0.05]",
  INFO: "border-sky-500/30 bg-sky-500/[0.04]",
};

export function AlertsPanel({
  anamnesisId,
  alerts,
  readOnly,
  onUpdated,
}: {
  anamnesisId: string;
  alerts: AnamnesisAlertDTO[];
  readOnly: boolean;
  onUpdated: (alert: AnamnesisAlertDTO) => void;
}) {
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [decision, setDecision] = useState("RELEASED");
  const [justification, setJustification] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  const pending = alerts
    .filter((a) => !a.decision)
    .sort((a, b) => (LEVEL_ORDER[a.level] ?? 9) - (LEVEL_ORDER[b.level] ?? 9));
  const resolved = alerts.filter((a) => a.decision);

  async function decide(alert: AnamnesisAlertDTO) {
    setSaving(alert.code);
    try {
      const res = await fetch(`/api/anamneses/${anamnesisId}/alerts`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: alert.code, decision, justification: justification.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível registrar a decisão.", "error");
        return;
      }
      onUpdated(data.alert);
      toast("Decisão registrada.");
      setOpenCode(null);
      setJustification("");
    } catch {
      toast("Erro ao conectar com o servidor.", "error");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-lg shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">Alertas da ficha</h2>
        <div className="flex gap-1.5">
          {pending.length > 0 && (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">
              {pending.length} pendente(s)
            </span>
          )}
          {resolved.length > 0 && (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">
              {resolved.length} decidido(s)
            </span>
          )}
        </div>
      </div>

      <p className="mt-1 text-xs text-zinc-500">
        Apoio à avaliação profissional. O sistema não diagnostica, prescreve nem libera procedimentos.
      </p>

      {pending.length === 0 ? (
        <p className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-3 text-sm text-emerald-300">
          Nenhum alerta pendente nesta ficha.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {pending.map((alert) => {
            const meta = ALERT_META[alert.level as keyof typeof ALERT_META] ?? ALERT_META.INFO;
            const isOpen = openCode === alert.code;
            return (
              <li key={alert.id} className={`rounded-lg border p-3 ${LEVEL_BORDER[alert.level] ?? LEVEL_BORDER.INFO}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{alert.title}</span>
                      <span className="rounded-full border border-current/30 px-2 py-0.5 text-[11px] opacity-80">
                        {meta.label}
                      </span>
                    </div>
                    {alert.detail && <p className="mt-1 whitespace-pre-line text-xs text-zinc-400">{alert.detail}</p>}
                  </div>
                  {!readOnly && (
                    <Button
                      variant="outline"
                      className="!px-3 !py-1.5 !text-xs"
                      onClick={() => {
                        setOpenCode(isOpen ? null : alert.code);
                        setDecision("RELEASED");
                        setJustification("");
                      }}
                    >
                      {isOpen ? "Fechar" : "Registrar decisão"}
                    </Button>
                  )}
                </div>

                {isOpen && !readOnly && (
                  <div className="mt-3 grid gap-2 border-t border-zinc-800 pt-3 sm:grid-cols-2">
                    <Select value={decision} onChange={(e) => setDecision(e.target.value)}>
                      {DECISION_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                    <Textarea
                      value={justification}
                      onChange={(e) => setJustification(e.target.value)}
                      placeholder="Justificativa / avaliação realizada"
                      className="min-h-10 sm:col-span-2"
                    />
                    <div className="flex justify-end sm:col-span-2">
                      <Button
                        className="!px-3 !py-1.5 !text-xs"
                        disabled={saving === alert.code}
                        onClick={() => void decide(alert)}
                      >
                        {saving === alert.code ? "Registrando..." : "Salvar decisão"}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {resolved.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-zinc-400">Decisões já registradas</summary>
          <ul className="mt-2 space-y-1.5">
            {resolved.map((alert) => (
              <li key={alert.id} className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-2 text-xs text-zinc-400">
                <span className="font-medium text-zinc-300">{alert.title}</span>
                {" · "}
                {DECISION_OPTIONS.find((d) => d.value === alert.decision)?.label ?? alert.decision}
                {alert.responsibleName ? ` · ${alert.responsibleName}` : ""}
                {alert.resolvedAt ? ` · ${new Date(alert.resolvedAt).toLocaleString("pt-BR")}` : ""}
                {alert.justification ? <p className="mt-1 text-zinc-500">{alert.justification}</p> : null}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
