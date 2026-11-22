import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { auditAnamnesis, findAnamnesis } from "@/modules/anamnesis/service";

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

/** Leitura restrita da foto (a recepção não tem anamnesis:clinical). */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> }
) {
  try {
    const { orgId } = await requirePermission("anamnesis:clinical");
    const { id, photoId } = await params;

    const photo = await db.anamnesisPhoto.findFirst({
      where: { id: photoId, anamnesisId: id, orgId },
      select: { dataUrl: true, mimeType: true, fileName: true },
    });
    if (!photo) return jsonOk({ error: "Foto não encontrada." }, 404);

    const match = DATA_URL.exec(photo.dataUrl);
    if (!match) return jsonOk({ error: "Arquivo indisponível." }, 404);

    const bytes = new Uint8Array(Buffer.from(match[2], "base64"));
    return new Response(bytes, {
      headers: {
        "Content-Type": photo.mimeType ?? match[1],
        "Content-Disposition": `inline; filename="${(photo.fileName ?? "anamnese").replace(/[^\w.-]/g, "_")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  includeInReport: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
  compareLabel: z.string().max(40).nullable().optional(),
});

/** Ajusta se a foto entra no PDF/impressão e suas legendas. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> }
) {
  try {
    const { orgId } = await requirePermission("anamnesis:write");
    const { id, photoId } = await params;
    const body = patchSchema.parse(await req.json().catch(() => ({})));

    const photo = await db.anamnesisPhoto.findFirst({
      where: { id: photoId, anamnesisId: id, orgId },
      select: { id: true },
    });
    if (!photo) return jsonOk({ error: "Foto não encontrada." }, 404);

    const updated = await db.anamnesisPhoto.update({
      where: { id: photo.id },
      data: {
        ...(body.includeInReport !== undefined ? { includeInReport: body.includeInReport } : {}),
        ...(body.notes !== undefined ? { notes: body.notes?.trim() || null } : {}),
        ...(body.compareLabel !== undefined ? { compareLabel: body.compareLabel?.trim() || null } : {}),
      },
      select: { id: true, includeInReport: true, notes: true, compareLabel: true },
    });
    return jsonOk({ photo: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Remove uma foto (a ficha em si permanece; histórico de exclusão fica na auditoria). */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> }
) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id, photoId } = await params;
    const existing = await findAnamnesis(orgId, id);
    if (existing.status === "COMPLETE") {
      return jsonOk({ error: "Ficha concluída: as fotos ficam preservadas no histórico." }, 409);
    }

    const photo = await db.anamnesisPhoto.findFirst({
      where: { id: photoId, anamnesisId: id, orgId },
      select: { id: true, kind: true },
    });
    if (!photo) return jsonOk({ error: "Foto não encontrada." }, 404);

    await db.$transaction(async (tx) => {
      await tx.anamnesisPhoto.delete({ where: { id: photo.id } });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.photo.remove",
        anamnesisId: id,
        meta: { photoId: photo.id, kind: photo.kind },
      });
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
