import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { createAppointment, BusinessError } from "@/modules/scheduling/appointments";
import { localDateTime } from "@/lib/datetime";

function friendlyError(err: unknown): never {
  if (err instanceof BusinessError) throw err;
  if (err instanceof Error && err.message.startsWith("CONFLITO:")) {
    throw new BusinessError(`Este horário acabou de ser ocupado (conflito às ${err.message.split(":")[1]}). Escolha outro horário.`);
  }
  if (err instanceof Error && err.message.startsWith("FORA_DO_HORARIO:")) {
    throw new BusinessError(err.message.split(":").slice(1).join(":"));
  }
  throw err;
}

export async function GET(req: NextRequest) {
  try {
    const { orgId } = await requirePermission("appointments:read");
    const url = new URL(req.url);
    const from = url.searchParams.get("from"); // YYYY-MM-DD
    const to = url.searchParams.get("to"); // YYYY-MM-DD
    const barberId = url.searchParams.get("barberId");
    const customerId = url.searchParams.get("customerId");
    const status = url.searchParams.get("status");

    const startAt = from ? localDateTime(from, "00:00") : undefined;
    const endBase = to ? localDateTime(to, "00:00") : undefined;
    const endAt = endBase ? new Date(endBase.getTime() + 24 * 60 * 60 * 1000) : undefined;

    const appointments = await db.appointment.findMany({
      where: {
        orgId,
        ...(startAt || endAt ? { startAt: { ...(startAt ? { gte: startAt } : {}), ...(endAt ? { lt: endAt } : {}) } } : {}),
        ...(barberId ? { barberId } : {}),
        ...(customerId ? { customerId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { startAt: "asc" },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
            // Indicador da Agenda: status da anamnese mais recente (sem nenhum dado clínico).
            anamneses: {
              select: { id: true, status: true, completedAt: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
        barber: { select: { id: true, name: true } },
        service: { select: { id: true, name: true, durationMin: true } },
        // A Agenda mostra o status do recebimento de cada atendimento concluído. Traz o
        // pagamento mais recente (o normal é existir no máximo um PAID por agendamento).
        payments: {
          where: { status: "PAID" },
          orderBy: { paidAt: "desc" },
          take: 1,
          select: { id: true, method: true, amountCents: true, paidAt: true },
        },
      },
    });

    return jsonOk({ items: appointments });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  customerId: z.string().min(1),
  barberId: z.string().min(1),
  serviceId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Hora inválida"),
  notes: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { orgId, session } = await requirePermission("appointments:write");
    const body = createSchema.parse(await req.json());

    const startAt = localDateTime(body.date, body.time);

    try {
      const appointment = await createAppointment({
        orgId,
        userId: session.userId,
        barberId: body.barberId,
        customerId: body.customerId,
        serviceId: body.serviceId,
        startAt,
        source: "ADMIN",
        notes: body.notes,
      });
      return jsonOk({ appointment }, 201);
    } catch (err) {
      friendlyError(err);
    }
  } catch (err) {
    return handleApiError(err);
  }
}
