"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { toast } from "@/components/toast";
import { SignaturePad } from "@/components/signature-pad";
import type { AnamnesisConsentDTO } from "@/modules/anamnesis/client-types";

const KIND_OPTIONS = [
  { value: "PROCEDURE", label: "Termo do procedimento" },
  { value: "PHOTO_DOCUMENTATION", label: "Autorização — registro fotográfico (documentação)" },
  { value: "PHOTO_PUBLICITY", label: "Autorização — uso de imagem (divulgação)" },
];

function kindLabel(kind: string) {
  return KIND_OPTIONS.find((k) => k.value === kind)?.label ?? kind;
}

export function ConsentStep({
  anamnesisId,
  consents,
  services,
  defaultCustomerName,
  defaultCpf,
  defaultProfessionalName,
  readOnly,
  onCreated,
}: {
  anamnesisId: string;
  consents: AnamnesisConsentDTO[];
  services: Array<{ id: string; name: string }>;
  defaultCustomerName: string;
  defaultCpf: string;
  defaultProfessionalName: string;
  readOnly: boolean;
  onCreated: (consent: AnamnesisConsentDTO) => void;
}) {
  const [kind, setKind] = useState("PROCEDURE");
  const [serviceId, setServiceId] = useState("");
  const [procedureName, setProcedureName] = useState("");
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [customerCpf, setCustomerCpf] = useState(defaultCpf);
  const [professionalName, setProfessionalName] = useState(defaultProfessionalName);
  const [accepted, setAccepted] = useState(true);
  const [signature, setSignature] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    const procedure =
      kind === "PHOTO_DOCUMENTATION"
        ? "Registro fotográfico — documentação"
        : kind === "PHOTO_PUBLICITY"
          ? "Uso de imagem — divulgação"
          : procedureName.trim();
    if (procedure.length < 2) return toast("Informe o procedimento.", "error");
    if (customerName.trim().length < 2) return toast("Informe o nome de quem assina.", "error");
    if (kind === "PROCEDURE" && !accepted) return toast("O cliente precisa aceitar o termo.", "error");

    setSaving(true);
    try {
      const res = await fetch(`/api/anamneses/${anamnesisId}/consents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          serviceId: kind === "PROCEDURE" ? serviceId || undefined : undefined,
          procedureName: procedure,
          accepted,
          customerName: customerName.trim(),
          customerCpf: customerCpf.trim() || undefined,
          professionalName: professionalName.trim() || undefined,
          signatureData: signature,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast(data.error ?? "Não foi possível registrar o termo.", "error");
      onCreated(data.consent);
      toast("Termo registrado.");
      setSignature(null);
      if (kind === "PROCEDURE") {
        setServiceId("");
        setProcedureName("");
      }
    } catch {
      toast("Erro ao conectar com o servidor.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {!readOnly && (
        <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/40 p-4">
          <div>
            <h3 className="text-sm font-medium">Registrar termo ou autorização</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              O aceite e a assinatura em tela são registrados com nome, CPF, data/hora e versão do termo.
              Não é certificação digital ICP-Brasil.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo">
              <Select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setAccepted(e.target.value !== "PROCEDURE" ? false : true);
                }}
              >
                {KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            {kind === "PROCEDURE" ? (
              <>
                <Field label="Procedimento cadastrado" hint="Opcional — só para vincular ao serviço.">
                  <Select
                    value={serviceId}
                    onChange={(e) => {
                      setServiceId(e.target.value);
                      const service = services.find((s) => s.id === e.target.value);
                      if (service) setProcedureName(service.name);
                    }}
                  >
                    <option value="">Não vincular</option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Procedimento">
                  <Input
                    value={procedureName}
                    onChange={(e) => setProcedureName(e.target.value)}
                    placeholder="Ex: limpeza de pele profunda"
                  />
                </Field>
              </>
            ) : (
              <div className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
                {kind === "PHOTO_DOCUMENTATION"
                  ? "Autoriza o registro para documentação e acompanhamento. O acesso fica restrito à equipe clínica."
                  : "Autoriza o uso das imagens em divulgação. É opcional e não pode ser exigida como condição para o atendimento."}
              </div>
            )}

            <Field label="Nome de quem assina">
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </Field>
            <Field label="CPF">
              <Input value={customerCpf} onChange={(e) => setCustomerCpf(e.target.value)} inputMode="numeric" />
            </Field>
            <Field label="Profissional responsável">
              <Input value={professionalName} onChange={(e) => setProfessionalName(e.target.value)} />
            </Field>
          </div>

          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="h-4 w-4 accent-gold-500"
            />
            {kind === "PROCEDURE"
              ? "Declaro que li, esclareci dúvidas e consinto com o procedimento."
              : accepted
                ? "Autorizo (assinatura opcional abaixo)."
                : "Não autorizo — registrar a recusa."}
          </label>

          <Field label="Assinatura na tela (opcional)">
            <SignaturePad onChange={setSignature} disabled={readOnly} />
          </Field>

          <div className="flex justify-end">
            <Button onClick={submit} disabled={saving}>
              {saving ? "Registrando..." : "Registrar termo"}
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Termos e autorizações registrados</h3>
        {consents.length === 0 ? (
          <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
            Nenhum termo registrado nesta ficha.
          </p>
        ) : (
          consents.map((consent) => (
            <details key={consent.id} className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
              <summary className="cursor-pointer text-sm">
                <span className="font-medium text-zinc-200">{consent.procedureName}</span>
                <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${
                  consent.accepted
                    ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border border-amber-500/30 bg-amber-500/10 text-amber-300"
                }`}>
                  {consent.accepted ? "aceito" : "recusado"}
                </span>
                <span className="ml-2 text-xs text-zinc-500">{kindLabel(consent.kind)}</span>
                <span className="ml-2 text-xs text-zinc-600">
                  {consent.acceptedAt ? new Date(consent.acceptedAt).toLocaleString("pt-BR") : "sem aceite"}
                </span>
              </summary>
              <div className="mt-2 space-y-2 text-xs text-zinc-400">
                <p>
                  Assinante: {consent.customerName ?? "—"}
                  {consent.customerCpf ? ` · CPF ${consent.customerCpf}` : ""}
                  {consent.professionalName ? ` · Profissional: ${consent.professionalName}` : ""}
                  {` · Versão ${consent.termVersion}`}
                </p>
                <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md border border-zinc-800 bg-zinc-900/60 p-3 font-sans text-[11px] leading-relaxed">
                  {consent.termText}
                </pre>
                {consent.signatureData && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={consent.signatureData} alt="Assinatura registrada" className="h-24 rounded border border-zinc-800 bg-white/95 object-contain px-2" />
                )}
              </div>
            </details>
          ))
        )}
      </div>
    </div>
  );
}
