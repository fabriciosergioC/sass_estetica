"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Field, Input, Select } from "@/components/ui";
import { toast } from "@/components/toast";

type Role = "ADMIN" | "MANAGER" | "RECEPTIONIST" | "BARBER";

type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  role: Role;
  status: string;
  createdAt: string;
};

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  RECEPTIONIST: "Recepção",
  BARBER: "Atendente",
};

type FormErrors = {
  name?: string;
  email?: string;
  password?: string;
  form?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function UsuariosPage() {
  const [items, setItems] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [role, setRole] = useState<Role>("RECEPTIONIST");
  const [errors, setErrors] = useState<FormErrors>({});
  // E-mail que já tem login: em vez de erro seco, oferecemos vincular a pessoa à clínica.
  const [existingUser, setExistingUser] = useState<{ id: string; name: string } | null>(null);
  // Troca de nível na lista "Quem tem acesso": o select só grava quando aperta Salvar.
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  // Papel de quem está logado: o botão de excluir só aparece para ADMIN.
  const [currentRole, setCurrentRole] = useState<Role | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Role>>({});
  const [savingRole, setSavingRole] = useState<string | null>(null);
  // Exclusão em duas etapas: primeiro "Excluir", depois "Confirmar exclusão".
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  // Nova senha definida pelo administrador para alguém da equipe.
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [passwordDraft, setPasswordDraft] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/team", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível carregar os usuários.", "error");
        return;
      }
      setItems(data.items ?? []);
      setCurrentUserId(data.currentUserId ?? null);
      setCurrentRole(data.role ?? null);
      // A lista recarregada manda: descarta trocas de nível que ficaram sem salvar.
      setDrafts({});
      setConfirmDelete(null);
      setPasswordFor(null);
      setPasswordDraft("");
      setPasswordError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function set(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((f) => ({ ...f, [key]: e.target.value }));
      setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
      setExistingUser(null);
    };
  }

  function validate(): FormErrors {
    const next: FormErrors = {};
    if (form.name.trim().length < 2) next.name = "Informe o nome.";
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Informe um e-mail válido.";
    if (form.password.length < 8) next.password = "A senha precisa ter ao menos 8 caracteres.";
    return next;
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    const next = validate();
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setSaving(true);
    setErrors({});
    setExistingUser(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 409 && data?.existingUser) {
          setExistingUser(data.existingUser);
          setErrors({ email: data.error ?? "Este e-mail já tem login." });
          return;
        }
        setErrors({ form: data.error ?? "Não foi possível criar o usuário." });
        return;
      }

      toast("Usuário criado.");
      setForm({ name: "", email: "", password: "" });
      setItems((prev) => [...prev, data.item]);
    } catch {
      setErrors({ form: "Falha de conexão. Tente novamente." });
    } finally {
      setSaving(false);
    }
  }

  async function linkUser() {
    if (!existingUser || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: existingUser.id, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors({ form: data.error ?? "Não foi possível dar acesso." });
        return;
      }
      toast("Acesso liberado.");
      setExistingUser(null);
      setForm({ name: "", email: "", password: "" });
      setItems((prev) => [...prev, data.item]);
    } catch {
      setErrors({ form: "Falha de conexão. Tente novamente." });
    } finally {
      setSaving(false);
    }
  }

  function clearDraft(memberId: string) {
    setDrafts((current) => {
      const next = { ...current };
      delete next[memberId];
      return next;
    });
  }

  async function saveRole(member: Member) {
    const role = drafts[member.id];
    if (!role || role === member.role || savingRole) return;

    setSavingRole(member.id);
    try {
      const res = await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível alterar o nível de acesso.", "error");
        clearDraft(member.id);
        return;
      }
      setItems((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, role: data.item.role as Role } : m))
      );
      clearDraft(member.id);
      toast("Nível de acesso atualizado.");
    } catch {
      toast("Falha de conexão. Tente novamente.", "error");
    } finally {
      setSavingRole(null);
    }
  }

  function openPassword(member: Member) {
    setPasswordFor(member.id);
    setPasswordDraft("");
    setPasswordError(null);
    setConfirmDelete(null);
  }

  function closePassword() {
    setPasswordFor(null);
    setPasswordDraft("");
    setPasswordError(null);
  }

  async function savePassword(member: Member) {
    if (passwordDraft.length < 8) {
      setPasswordError("A senha precisa ter ao menos 8 caracteres.");
      return;
    }
    if (savingPassword) return;

    setSavingPassword(member.id);
    setPasswordError(null);
    try {
      const res = await fetch(`/api/team/${member.id}/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordDraft }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPasswordError(data.error ?? "Não foi possível alterar a senha.");
        return;
      }
      toast(`Senha de ${member.name} alterada.`);
      closePassword();
    } catch {
      setPasswordError("Falha de conexão. Tente novamente.");
    } finally {
      setSavingPassword(null);
    }
  }

  async function removeMember(member: Member) {
    if (deleting) return;
    setDeleting(member.id);
    try {
      const res = await fetch("/api/team", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error ?? "Não foi possível excluir o usuário.", "error");
        return;
      }
      setItems((prev) => prev.filter((m) => m.id !== member.id));
      toast(data.loginDeleted ? "Usuário excluído." : "Acesso removido desta clínica.");
    } catch {
      toast("Falha de conexão. Tente novamente.", "error");
    } finally {
      setDeleting(null);
      setConfirmDelete(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Usuários</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Logins que acessam esta clínica. Cada pessoa entra com o próprio e-mail e senha.
        </p>
      </header>

      <Card className="p-5">
        <h2 className="font-medium">Novo usuário</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Se o e-mail já tiver login na plataforma, oferecemos só dar acesso a esta clínica — a
          senha da pessoa não muda.
        </p>

        <form onSubmit={createUser} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Nome" error={errors.name}>
            <Input value={form.name} onChange={set("name")} placeholder="Nome da pessoa" />
          </Field>
          <Field label="E-mail" error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={set("email")}
              placeholder="pessoa@email.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Senha" hint="Mínimo de 8 caracteres" error={errors.password}>
            <Input
              type="password"
              value={form.password}
              onChange={set("password")}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </Field>
          <Field label="Papel">
            <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="ADMIN">Administrador</option>
              <option value="MANAGER">Gerente</option>
              <option value="RECEPTIONIST">Recepção</option>
              <option value="BARBER">Atendente</option>
            </Select>
          </Field>

          {existingUser && (
            <div className="sm:col-span-2 rounded-lg border border-gold-500/40 bg-gold-500/5 p-3">
              <p className="text-sm text-zinc-300">
                <strong className="font-medium text-gold-300">{existingUser.name}</strong> já tem
                login na plataforma. Dar acesso a esta clínica como{" "}
                {ROLE_LABEL[role].toLowerCase()}?
              </p>
              <Button
                type="button"
                variant="secondary"
                className="mt-2"
                onClick={linkUser}
                disabled={saving}
              >
                {saving ? "Liberando..." : "Dar acesso a esta clínica"}
              </Button>
            </div>
          )}

          {errors.form && (
            <p className="sm:col-span-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
              {errors.form}
            </p>
          )}

          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? "Criando..." : "Criar usuário"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Quem tem acesso</h2>
          <Button variant="ghost" onClick={load} disabled={loading}>
            {loading ? "Atualizando..." : "Atualizar"}
          </Button>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          Mude o nível para dar mais ou menos acesso dentro desta clínica. Como administrador,
          você também define uma nova senha e pode excluir usuários.
        </p>

        {!loading && items.length === 0 && (
          <p className="mt-4 text-sm text-zinc-500">Nenhum usuário ainda.</p>
        )}

        {items.length > 0 && (
          <div className="mt-4 divide-y divide-zinc-800">
            {items.map((m) => {
              const draft = drafts[m.id] ?? m.role;
              const changed = draft !== m.role;
              // Plataforma e a própria pessoa não têm o nível alterado por esta tela.
              const locked = m.isSuperAdmin || m.userId === currentUserId;

              return (
                <div key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 truncate text-sm text-zinc-200">
                      {m.name}
                      <Badge tone={m.role === "ADMIN" ? "gold" : "neutral"}>
                        {ROLE_LABEL[m.role] ?? m.role}
                      </Badge>
                      {m.status !== "ACTIVE" && <Badge tone="amber">{m.status}</Badge>}
                      {m.isSuperAdmin && <Badge tone="blue">plataforma</Badge>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">{m.email}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Select
                      value={draft}
                      onChange={(e) =>
                        setDrafts((current) => ({ ...current, [m.id]: e.target.value as Role }))
                      }
                      disabled={locked || savingRole === m.id}
                      aria-label={`Nível de acesso de ${m.name}`}
                      title={
                        m.isSuperAdmin
                          ? "Acesso da plataforma — não é alterado aqui."
                          : m.userId === currentUserId
                            ? "Você não pode alterar o seu próprio nível."
                            : "Mudar o nível de acesso nesta clínica"
                      }
                      className="w-40"
                    >
                      <option value="ADMIN">Administrador</option>
                      <option value="MANAGER">Gerente</option>
                      <option value="RECEPTIONIST">Recepção</option>
                      <option value="BARBER">Atendente</option>
                    </Select>
                    {changed && (
                      <Button
                        variant="secondary"
                        onClick={() => saveRole(m)}
                        disabled={savingRole === m.id}
                      >
                        {savingRole === m.id ? "Salvando..." : "Salvar"}
                      </Button>
                    )}
                    {currentRole === "ADMIN" && !m.isSuperAdmin && m.userId !== currentUserId && (
                      <Button
                        variant="outline"
                        onClick={() => openPassword(m)}
                        disabled={Boolean(deleting) || Boolean(savingPassword)}
                        title={`Definir uma nova senha para ${m.name}`}
                      >
                        Senha
                      </Button>
                    )}
                    {currentRole === "ADMIN" &&
                      !m.isSuperAdmin &&
                      m.userId !== currentUserId &&
                      (confirmDelete === m.id ? (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="danger"
                            onClick={() => removeMember(m)}
                            disabled={deleting === m.id}
                          >
                            {deleting === m.id ? "Excluindo..." : "Confirmar exclusão"}
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => setConfirmDelete(null)}
                            disabled={deleting === m.id}
                          >
                            Cancelar
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                          onClick={() => setConfirmDelete(m.id)}
                          disabled={Boolean(deleting)}
                          title={`Excluir ${m.name} desta clínica`}
                        >
                          Excluir
                        </Button>
                      ))}
                  </div>

                  {passwordFor === m.id && (
                    <div className="mt-2 w-full basis-full rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                        <div className="flex-1">
                          <Field
                            label={`Nova senha de ${m.name}`}
                            hint="Mínimo de 8 caracteres"
                            error={passwordError ?? undefined}
                          >
                            <Input
                              type="password"
                              value={passwordDraft}
                              onChange={(e) => {
                                setPasswordDraft(e.target.value);
                                setPasswordError(null);
                              }}
                              placeholder="••••••••"
                              autoComplete="new-password"
                              autoFocus
                            />
                          </Field>
                        </div>
                        <div className="flex gap-2 sm:pt-6">
                          <Button
                            onClick={() => savePassword(m)}
                            disabled={savingPassword === m.id}
                          >
                            {savingPassword === m.id ? "Salvando..." : "Salvar senha"}
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={closePassword}
                            disabled={savingPassword === m.id}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        A pessoa é desconectada e entra com a senha nova.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
