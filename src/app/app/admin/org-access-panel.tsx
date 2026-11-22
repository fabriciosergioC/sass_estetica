"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Field, Input } from "@/components/ui";
import { toast } from "@/components/toast";

type OrgItem = {
  id: string;
  name: string;
  slug: string;
  status: string;
  accessStatus: string;
  trialEndsAt: string | null;
  accessReleasedAt: string | null;
  createdAt: string;
  memberCount: number;
  open: boolean;
  trialRemainingSec: number;
};

type Action = "release" | "block" | "trial";

function when(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function countdown(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  if (days > 0) return `${days}d ${Math.floor((seconds % 86400) / 3600)}h`;
  const hours = Math.floor(seconds / 3600);
  if (hours > 0) return `${hours}h ${Math.floor((seconds % 3600) / 60)}min`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function accessBadge(org: OrgItem) {
  if (!org.open) {
    return (
      <Badge tone="red">
        {org.accessStatus === "BLOCKED" ? "Bloqueada" : "Teste vencido"}
      </Badge>
    );
  }
  if (org.accessStatus === "TRIAL") {
    return <Badge tone="gold">Teste — restam {countdown(org.trialRemainingSec)}</Badge>;
  }
  return <Badge tone="green">Liberada</Badge>;
}

export function OrgAccessPanel() {
  const [items, setItems] = useState<OrgItem[]>([]);
  const [trial, setTrial] = useState(90);
  const [trialLabel, setTrialLabel] = useState("3 meses");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingContact, setSavingContact] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/org-access", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível carregar as clínicas.", "error");
        return;
      }
      setItems(data.items ?? []);
      setTrial(data.trialDays ?? 90);
      setTrialLabel(data.trialLabel ?? "3 meses");
      setContact(data.contactWhatsApp ?? "");
    } catch {
      toast("Falha de conexão. Tente novamente.", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function run(orgId: string, action: Action) {
    if (busy) return;
    setBusy(`${orgId}:${action}`);
    try {
      const res = await fetch("/api/admin/org-access", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, action, days: trial }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível alterar o acesso.", "error");
        return;
      }
      setItems((prev) => prev.map((o) => (o.id === orgId ? (data.item as OrgItem) : o)));
      toast(
        action === "release"
          ? "Acesso liberado."
          : action === "block"
            ? "Clínica bloqueada."
            : `Teste de ${trialLabel} reiniciado.`
      );
    } catch {
      toast("Falha de conexão. Tente novamente.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function saveContact() {
    if (savingContact) return;
    setSavingContact(true);
    try {
      const res = await fetch("/api/admin/org-access", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactWhatsApp: contact }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível salvar o contato.", "error");
        return;
      }
      setContact(data.contactWhatsApp ?? "");
      toast("Contato salvo.");
    } catch {
      toast("Falha de conexão. Tente novamente.", "error");
    } finally {
      setSavingContact(false);
    }
  }

  const blockedCount = items.filter((o) => !o.open).length;

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <h2 className="font-medium">WhatsApp de contato</h2>
        <p className="mt-1 text-xs text-zinc-500">
          É o número dos botões "Contratar agora" (aviso de teste e tela de bloqueio), para a
          clínica contratar e pedir a liberação.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="Número com DDI" hint="Ex.: 5511999999999">
              <Input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="5511999999999"
                inputMode="tel"
                maxLength={20}
              />
            </Field>
          </div>
          <Button onClick={saveContact} disabled={savingContact}>
            {savingContact ? "Salvando..." : "Salvar contato"}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-medium">Acesso das clínicas</h2>
            <p className="mt-1 text-xs text-zinc-500">
              Clínica nova entra em teste de {trialLabel} e é fechada sozinha no fim. Libere
              aqui depois da contratação.
              {blockedCount > 0 && (
                <span className="ml-1 text-amber-400">
                  {blockedCount} aguardando liberação.
                </span>
              )}
            </p>
          </div>
          <Button variant="ghost" onClick={load} disabled={loading}>
            {loading ? "Atualizando..." : "Atualizar"}
          </Button>
        </div>

        {!loading && items.length === 0 && (
          <p className="mt-4 text-sm text-zinc-500">Nenhuma clínica cadastrada ainda.</p>
        )}

        {items.length > 0 && (
          <div className="mt-4 divide-y divide-zinc-800">
            {items.map((org) => (
              <div key={org.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm text-zinc-200">
                    <span className="truncate font-medium">{org.name}</span>
                    {accessBadge(org)}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    /{org.slug} · {org.memberCount}{" "}
                    {org.memberCount === 1 ? "usuário" : "usuários"} · criada {when(org.createdAt)}
                    {org.accessReleasedAt ? ` · liberada ${when(org.accessReleasedAt)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!org.open && (
                    <Button
                      variant="action"
                      onClick={() => run(org.id, "release")}
                      disabled={busy === `${org.id}:release`}
                    >
                      {busy === `${org.id}:release` ? "Liberando..." : "Liberar"}
                    </Button>
                  )}
                  {org.open && org.accessStatus !== "BLOCKED" && (
                    <Button
                      variant="danger"
                      onClick={() => run(org.id, "block")}
                      disabled={busy === `${org.id}:block`}
                    >
                      {busy === `${org.id}:block` ? "Bloqueando..." : "Bloquear"}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => run(org.id, "trial")}
                    disabled={busy === `${org.id}:trial`}
                    title="Reinicia o teste a partir de agora"
                  >
                    {busy === `${org.id}:trial` ? "Reiniciando..." : `Teste +${trialLabel}`}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
