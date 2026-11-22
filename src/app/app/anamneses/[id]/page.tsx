import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { findAnamnesis, toDetailsDTO } from "@/modules/anamnesis/service";
import type { AnamnesisClientDTO } from "@/modules/anamnesis/client-types";
import { AnamnesisEditor } from "./anamnesis-editor";

export default async function AnamnesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, session, role } = await requirePermission("anamnesis:read");
  // Recepção enxerga a ficha só na listagem (status); o conteúdo clínico é da equipe técnica.
  if (!can(role, "anamnesis:clinical")) redirect("/app/anamneses");
  const { id } = await params;

  const record = await findAnamnesis(orgId, id);
  const [org, barbers, services] = await Promise.all([
    db.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
    db.barber.findMany({
      where: { orgId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.service.findMany({
      where: { orgId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  // Datas viram string na fronteira server→client (mesmo formato que o fetch da API devolve).
  const initial = JSON.parse(JSON.stringify(toDetailsDTO(record))) as AnamnesisClientDTO;

  return (
    <AnamnesisEditor
      initial={initial}
      orgName={org?.name ?? "Clínica"}
      userName={session.name}
      barbers={barbers}
      services={services}
    />
  );
}
