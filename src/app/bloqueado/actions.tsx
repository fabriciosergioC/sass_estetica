"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export function BlockedLogout() {
  const [loading, setLoading] = useState(false);

  async function logout() {
    if (loading) return;
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      // Navegação completa: limpa o cache do App Router da clínica bloqueada.
      window.location.replace("/login");
    }
  }

  return (
    <Button variant="ghost" onClick={logout} disabled={loading}>
      {loading ? "Saindo..." : "Sair e entrar com outra conta"}
    </Button>
  );
}
