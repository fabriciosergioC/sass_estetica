import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { auditAnamnesis, findAnamnesis } from "@/modules/anamnesis/service";

const evolutionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  procedure: z.string().trim().max(160).optional(),
  sessionNumber: z.coerce.number().int().min(0).max(999).optional().nullable(),
  notes: z.string().trim().min(2, "Descreva a evolução").max(6000),
  reaction: z.string().trim().max(1000).optional(),
  professionalName: z.string().trim().max(120).optional(),
  recommendation: z.string().trim().max(1000).optional(),
});

/** Registro de evolução/sessão — histórico clínico que nunca é sobrescrito. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { orgId, session } = await requirePermission("anamnesis:write");
    const { id } = await params;
    const existing = await findAnamnesis(orgId, id);
    const body = evolutionSchema.parse(await req.json().catch(() => ({})));

    const evolution = await db.$transaction(async (tx) => {
      const created = await tx.anamnesisEvolution.create({
        data: {
          orgId,
          anamnesisId: existing.id,
          customerId: existing.customerId,
          date: body.date ? new Date(`${body.date}T12:00:00`) : new Date(),
          procedure: body.procedure,
          sessionNumber: body.sessionNumber ?? null,
          notes: body.notes,
          reaction: body.reaction,
          professionalName: body.professionalName ?? existing.professionalBarber?.name ?? null,
          recommendation: body.recommendation,
          createdById: session.userId,
        },
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.evolution",
        anamnesisId: existing.id,
        meta: { evolutionId: created.id, sessionNumber: created.sessionNumber },
      });
      return created;
    });

    return jsonOk({ evolution }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
