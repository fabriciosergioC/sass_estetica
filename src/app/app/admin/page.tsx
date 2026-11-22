import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SignupTokensPanel } from "./signup-tokens-panel";
import { OrgAccessPanel } from "./org-access-panel";

export default async function AdminPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.isSuperAdmin) redirect("/app");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Administração da plataforma</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Liberação do acesso das clínicas e tokens que autorizam novos cadastros.
        </p>
      </header>

      <OrgAccessPanel />

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Cadastro de novas clínicas</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Tokens que liberam a tela “Criar clínica”. Clínica criada com um token destes entra
            automaticamente em teste gratuito.
          </p>
        </div>
        <SignupTokensPanel />
      </section>
    </div>
  );
}
