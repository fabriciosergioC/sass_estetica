"use client";

import { useRef, useState } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { toast } from "@/components/toast";
import { PHOTO_KINDS } from "@/modules/anamnesis/catalog";
import type { AnamnesisPhotoDTO } from "@/modules/anamnesis/client-types";

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Falha ao ler a imagem."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Imagem inválida."));
    img.src = src;
  });
}

/** Reduz no navegador (máx. 1400px, JPEG 82%) para caber no banco sem perder utilidade clínica. */
async function compress(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Selecione uma imagem.");
  if (file.size > 15 * 1024 * 1024) throw new Error("A imagem original passa de 15 MB.");
  const dataUrl = await readFile(file);
  const img = await loadImage(dataUrl);
  const max = 1400;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function PhotoStep({
  anamnesisId,
  photos,
  readOnly,
  onChange,
}: {
  anamnesisId: string;
  photos: AnamnesisPhotoDTO[];
  readOnly: boolean;
  onChange: (photos: AnamnesisPhotoDTO[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState("FRONT");
  const [takenAt, setTakenAt] = useState("");
  const [procedure, setProcedure] = useState("");
  const [compareLabel, setCompareLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [includeInReport, setIncludeInReport] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);

  async function upload() {
    if (!file) return toast("Escolha uma foto.", "error");
    setUploading(true);
    try {
      const dataUrl = await compress(file);
      const res = await fetch(`/api/anamneses/${anamnesisId}/photos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataUrl,
          kind,
          takenAt: takenAt || undefined,
          procedure: procedure.trim() || undefined,
          compareLabel: compareLabel.trim() || undefined,
          notes: notes.trim() || undefined,
          includeInReport,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast(data.error ?? "Não foi possível enviar a foto.", "error");
      onChange([...photos, data.photo]);
      toast("Foto adicionada.");
      setFile(null);
      setTakenAt("");
      setProcedure("");
      setCompareLabel("");
      setNotes("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      toast(err instanceof Error ? err.message : "Não foi possível processar a imagem.", "error");
    } finally {
      setUploading(false);
    }
  }

  async function remove(photo: AnamnesisPhotoDTO) {
    if (!window.confirm("Remover esta foto da ficha?")) return;
    try {
      const res = await fetch(`/api/anamneses/${anamnesisId}/photos/${photo.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast(data.error ?? "Não foi possível remover a foto.", "error");
      onChange(photos.filter((p) => p.id !== photo.id));
      setCompare((prev) => prev.filter((id) => id !== photo.id));
      toast("Foto removida.");
    } catch {
      toast("Erro ao conectar com o servidor.", "error");
    }
  }

  async function toggleReport(photo: AnamnesisPhotoDTO, value: boolean) {
    onChange(photos.map((p) => (p.id === photo.id ? { ...p, includeInReport: value } : p)));
    const res = await fetch(`/api/anamneses/${anamnesisId}/photos/${photo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ includeInReport: value }),
    });
    if (!res.ok) {
      onChange(photos);
      toast("Não foi possível atualizar a foto.", "error");
    }
  }

  function toggleCompare(id: string) {
    setCompare((prev) => {
      if (prev.includes(id)) return prev.filter((p) => p !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const selected = compare
    .map((id) => photos.find((p) => p.id === id))
    .filter((p): p is AnamnesisPhotoDTO => Boolean(p));

  return (
    <div className="space-y-4">
      {!readOnly && (
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-4">
          <h3 className="text-sm font-medium">Adicionar foto</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Arquivo" hint="JPG, PNG ou WebP. A imagem é reduzida automaticamente.">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-1 file:text-sm file:text-zinc-200"
              />
            </Field>
            <Field label="Tipo">
              <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                {PHOTO_KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Data da foto">
              <Input type="date" value={takenAt} onChange={(e) => setTakenAt(e.target.value)} />
            </Field>
            <Field label="Procedimento relacionado">
              <Input value={procedure} onChange={(e) => setProcedure(e.target.value)} placeholder="Ex: peeling de diamante" />
            </Field>
            <Field label="Rótulo para comparação">
              <Input value={compareLabel} onChange={(e) => setCompareLabel(e.target.value)} placeholder="Antes / Depois / Sessão 1" />
            </Field>
            <Field label="Observações">
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Região, ângulo, evolução..." />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={includeInReport}
                onChange={(e) => setIncludeInReport(e.target.checked)}
                className="h-4 w-4 accent-gold-500"
              />
              Incluir no PDF/impressão
            </label>
            <Button onClick={upload} disabled={uploading || !file} className="!px-3 !py-1.5 !text-xs">
              {uploading ? "Enviando..." : "Enviar foto"}
            </Button>
          </div>
        </div>
      )}

      {photos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
          Nenhuma foto registrada. As imagens ficam com acesso restrito à equipe clínica.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo) => {
            const kindLabel = PHOTO_KINDS.find((k) => k.value === photo.kind)?.label ?? photo.kind;
            return (
              <figure key={photo.id} className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/anamneses/${anamnesisId}/photos/${photo.id}`}
                  alt={photo.notes ?? kindLabel}
                  className="h-40 w-full object-cover"
                  loading="lazy"
                />
                <figcaption className="space-y-1 p-2 text-xs text-zinc-400">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-200">{photo.compareLabel || kindLabel}</span>
                    {photo.takenAt && <span>{new Date(photo.takenAt).toLocaleDateString("pt-BR")}</span>}
                  </div>
                  {photo.procedure && <p className="truncate">{photo.procedure}</p>}
                  {photo.notes && <p className="line-clamp-2 text-zinc-500">{photo.notes}</p>}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={compare.includes(photo.id)}
                        onChange={() => toggleCompare(photo.id)}
                        className="h-3.5 w-3.5 accent-gold-500"
                      />
                      comparar
                    </label>
                    {!readOnly && (
                      <>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={photo.includeInReport}
                            onChange={(e) => void toggleReport(photo, e.target.checked)}
                            className="h-3.5 w-3.5 accent-gold-500"
                          />
                          no PDF
                        </label>
                        <button onClick={() => void remove(photo)} className="ml-auto text-red-400 hover:text-red-300">
                          excluir
                        </button>
                      </>
                    )}
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      {selected.length === 2 && (
        <div className="rounded-lg border border-gold-500/30 bg-gold-500/[0.04] p-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gold-300">Comparação visual</p>
          <div className="grid grid-cols-2 gap-3">
            {selected.map((photo) => (
              <figure key={photo.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/anamneses/${anamnesisId}/photos/${photo.id}`}
                  alt={photo.notes ?? "Comparação"}
                  className="h-56 w-full rounded-lg object-cover"
                />
                <figcaption className="mt-1 text-center text-xs text-zinc-400">
                  {photo.compareLabel || PHOTO_KINDS.find((k) => k.value === photo.kind)?.label}
                  {photo.takenAt ? ` · ${new Date(photo.takenAt).toLocaleDateString("pt-BR")}` : ""}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
