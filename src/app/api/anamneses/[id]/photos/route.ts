import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { PHOTO_KINDS } from "@/modules/anamnesis/catalog";
import { auditAnamnesis, findAnamnesis } from "@/modules/anamnesis/service";

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_BYTES = 4 * 1024 * 1024;

const photoSchema = z.object({
  dataUrl: z.string().min(50),
  kind: z.enum(PHOTO_KINDS.map((k) => k.value) as [string, ...string[]]).default("OTHER"),
  fileName: z.string().max(160).optional(),
  mimeType: z.string().max(60).optional(),
  takenAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  procedure: z.string().max(160).optional(),
  notes: z.string().max(1000).optional(),
  compareLabel: z.string().max(40).optional(),
  includeInReport: z.boolean().optional().default(true),
});

/**
 * Upload de foto da anamnese. A imagem chega já reduzida pelo navegador (canvas) como data
 * URL e fica no banco — mesma estratégia do WhatsAppMedia, que sobrevive a redeploy no Railway.
 * Nunca é servida por URL pública: a leitura passa por /photos/[photoId] com permissão clínica.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const existing = await findAnamnesis(orgId, id);
    const body = photoSchema.parse(await req.json().catch(() => ({})));

    const match = DATA_URL.exec(body.dataUrl);
    if (!match) {
      return jsonOk({ error: "Formato de imagem inválido. Use JPG, PNG ou WebP." }, 400);
    }
    const mimeType = match[1];
    const decodedBytes = Math.floor((match[2].length * 3) / 4);
    if (decodedBytes > MAX_BYTES) {
      return jsonOk({ error: "Imagem muito grande. O limite é 4 MB por foto." }, 413);
    }

    const photo = await db.$transaction(async (tx) => {
      const created = await tx.anamnesisPhoto.create({
        data: {
          orgId,
          anamnesisId: existing.id,
          customerId: existing.customerId,
          kind: body.kind,
          dataUrl: body.dataUrl,
          mimeType,
          fileName: body.fileName,
          sizeBytes: decodedBytes,
          takenAt: body.takenAt ? new Date(`${body.takenAt}T12:00:00`) : null,
          procedure: body.procedure,
          notes: body.notes,
          compareLabel: body.compareLabel,
          includeInReport: body.includeInReport,
          createdById: session.userId,
        },
        select: {
          id: true,
          kind: true,
          mimeType: true,
          fileName: true,
          sizeBytes: true,
          takenAt: true,
          procedure: true,
          notes: true,
          compareLabel: true,
          includeInReport: true,
          createdAt: true,
        },
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.photo.add",
        anamnesisId: existing.id,
        meta: { photoId: created.id, kind: created.kind },
      });
      return created;
    });

    return jsonOk({ photo }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
