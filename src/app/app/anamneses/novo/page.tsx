import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { NewAnamnesisForm } from "./new-anamnesis-form";

export default async function NovaAnamnesePage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string; appointmentId?: string }>;
}) {
  const { orgId, role } = await requirePermission("anamnesis:read");
  if (!can(role, "anamnesis:write")) redirect("/app/anamneses");
  const params = await searchParams;

  const preselected = params.customerId
    ? await db.customer.findFirst({
        where: { id: params.customerId, orgId },
        select: { id: true, name: true, phone: true },
      })
    : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href="/app/anamneses" className="text-sm text-zinc-500 hover:text-zinc-300">
          ← Anamnese
        </Link>
      </div>

      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Nova anamnese</h1>
        <p className="mt-1 text-sm text-zinc-500">
          A ficha usa o cadastro existente da cliente — não cria um segundo cadastro.
          {preselected ? " Os dados cadastrais serão importados automaticamente." : ""}
        </p>
      </header>

      <NewAnamnesisForm
        preselected={preselected}
        appointmentId={params.appointmentId ?? null}
      />
    </div>
  );
}
