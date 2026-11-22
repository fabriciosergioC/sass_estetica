"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Field, Input } from "@/components/ui";
import { toast } from "@/components/toast";
import { formatPhone } from "@/lib/format";

type CustomerOption = { id: string; name: string; phone: string };

export function NewAnamnesisForm({
  preselected,
  appointmentId,
}: {
  preselected: CustomerOption | null;
  appointmentId: string | null;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [selected, setSelected] = useState<CustomerOption | null>(preselected);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (selected) return;
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ pageSize: "10" });
        if (q.trim()) params.set("q", q.trim());
        const res = await fetch(`/api/customers?${params}`);
        const data = await res.json().catch(() => ({}));
        setOptions(data.items ?? []);
      } catch {
        setOptions([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, selected]);

  async function create() {
    setError("");
    if (!selected) return setError("Selecione a cliente.");
    setSaving(true);
    try {
      const res = await fetch("/api/anamneses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selected.id,
          appointmentId: appointmentId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Não foi possível criar a ficha.");
      toast("Anamnese criada.");
      router.push(`/app/anamneses/${data.id}`);
    } catch {
      setError("Erro ao conectar com o servidor.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      <Field label="Cliente" hint="Busque por nome, telefone ou CPF. O cadastro existente será importado.">
        {selected ? (
          <div className="flex items-center justify-between rounded-lg border border-gold-500/40 bg-gold-500/5 px-3 py-2">
            <div>
              <p className="text-sm font-medium text-gold-300">{selected.name}</p>
              <p className="text-xs text-zinc-400">{formatPhone(selected.phone)}</p>
            </div>
            <button
              type="button"
              className="text-xs text-zinc-400 hover:text-zinc-200"
              onClick={() => {
                setSelected(null);
                setOptions([]);
              }}
            >
              trocar
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar cliente..."
              autoFocus
            />
            <div className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800">
              {options.length === 0 ? (
                <p className="px-3 py-3 text-sm text-zinc-500">Nenhum cliente encontrado.</p>
              ) : (
                options.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-zinc-800/60"
                    onClick={() => setSelected(c)}
                  >
                    <span>{c.name}</span>
                    <span className="text-xs text-zinc-500">{formatPhone(c.phone)}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </Field>

      {appointmentId && (
        <p className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-500">
          Esta ficha ficará vinculada ao agendamento de origem.
        </p>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => router.push("/app/anamneses")} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={create} disabled={saving || !selected}>
          {saving ? "Criando..." : "Criar ficha"}
        </Button>
      </div>
    </Card>
  );
}
