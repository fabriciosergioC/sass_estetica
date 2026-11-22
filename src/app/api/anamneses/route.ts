import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError, parsePagination } from "@/lib/api";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { containsCI } from "@/lib/search";
import { toDateInput } from "@/lib/format";
import {
  ANAMNESIS_STATUSES,
  auditAnamnesis,
  toSummaryDTO,
} from "@/modules/anamnesis/service";

/**
 * /api/anamneses — listagem e criação.
 *
 * A listagem é a única parte clínica que a recepção acessa, e mesmo assim só recebe
 * nome/telefone/status: nenhum sintoma, medicação ou foto sai por aqui para esse papel.
 */

export async function GET(req: NextRequest) {
  try {
    const { orgId, role } = await requirePermission("anamnesis:read");
    const url = new URL(req.url);
    const { skip, take, page } = parsePagination(url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const status = url.searchParams.get("status") ?? "";
    const customerId = url.searchParams.get("customerId") ?? "";

    const validStatus = (ANAMNESIS_STATUSES as readonly string[]).includes(status) ? status : "";

    const where = {
      orgId,
      ...(customerId ? { customerId } : {}),
      ...(validStatus ? { status: validStatus } : {}),
      ...(q
        ? {
            customer: {
              is: {
                OR: [
                  { name: containsCI(q) },
                  { phone: containsCI(q) },
                  { cpf: containsCI(q) },
                ],
              },
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      db.anamnesis.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          status: true,
          version: true,
          customerId: true,
          completedAt: true,
          filledAt: true,
          createdAt: true,
          updatedAt: true,
          customer: { select: { name: true, phone: true } },
          professionalBarber: { select: { name: true } },
          alerts: { select: { level: true, decision: true } },
        },
      }),
      db.anamnesis.count({ where }),
    ]);

    return jsonOk({
      items: items.map(toSummaryDTO),
      total,
      page,
      canViewClinical: can(role, "anamnesis:clinical"),
      canWrite: can(role, "anamnesis:write"),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  customerId: z.string().min(1, "Escolha o cliente"),
  appointmentId: z.string().optional().nullable(),
  professionalId: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const { orgId, role, session } = await requirePermission("anamnesis:read");
    if (!can(role, "anamnesis:write")) {
      return jsonOk({ error: "Seu nível de acesso não permite criar anamnese." }, 403);
    }
    const body = createSchema.parse(await req.json().catch(() => ({})));

    const customer = await db.customer.findFirst({
      where: { id: body.customerId, orgId },
      select: {
        id: true,
        name: true,
        phone: true,
        birthday: true,
        cpf: true,
        email: true,
        address: true,
        profession: true,
        emergencyContact: true,
        emergencyPhone: true,
      },
    });
    if (!customer) return jsonOk({ error: "Cliente não encontrado nesta clínica." }, 404);

    let appointmentId: string | null = null;
    if (body.appointmentId) {
      const appointment = await db.appointment.findFirst({
        where: { id: body.appointmentId, orgId, customerId: customer.id },
        select: { id: true },
      });
      if (!appointment) return jsonOk({ error: "Agendamento não encontrado para este cliente." }, 404);
      appointmentId = appointment.id;
    }

    let professionalId: string | null = null;
    if (body.professionalId) {
      const barber = await db.barber.findFirst({
        where: { id: body.professionalId, orgId },
        select: { id: true },
      });
      if (!barber) return jsonOk({ error: "Profissional não encontrado nesta clínica." }, 404);
      professionalId = barber.id;
    }

    const identification = {
      fullName: customer.name,
      cpf: customer.cpf ?? "",
      birthDate: customer.birthday ? toDateInput(customer.birthday) : "",
      phone: customer.phone,
      whatsapp: customer.phone,
      email: customer.email ?? "",
      address: customer.address ?? "",
      profession: customer.profession ?? "",
      emergencyContact: customer.emergencyContact ?? "",
      emergencyPhone: customer.emergencyPhone ?? "",
      filledAt: toDateInput(new Date()),
    };

    const created = await db.$transaction(async (tx) => {
      const anamnesis = await tx.anamnesis.create({
        data: {
          orgId,
          customerId: customer.id,
          appointmentId,
          professionalId,
          createdById: session.userId,
          identification,
        },
      });
      await auditAnamnesis(tx, {
        orgId,
        userId: session.userId,
        action: "anamnesis.create",
        anamnesisId: anamnesis.id,
        meta: { customerId: customer.id, appointmentId, professionalId },
      });
      return anamnesis;
    });

    return jsonOk({ id: created.id }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
