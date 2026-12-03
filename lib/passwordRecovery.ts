import type { SupabaseClient } from "@supabase/supabase-js";
import { recoveryTokens } from "./recoveryLink";

/** O cliente recebido é efêmero e exclusivo da recuperação; nunca usa a sessão aberta no app. */
function makeRecovery(client: SupabaseClient, target: string) {
  let valid = true, saving = false;
  return {
    invalidate() { valid = false; },
    async save(password: string) {
      if (!valid || saving) throw new Error("Link de recuperação inválido.");
      saving = true;
      try {
        const current = await client.auth.getUser();
        if (!valid || current.error || current.data.user?.id !== target) throw new Error("Link de recuperação inválido.");
        const result = await client.auth.updateUser({ password });
        if (result.error) throw result.error;
        valid = false;
      } finally { saving = false; }
    },
  };
}

export async function preparePasswordRecovery(url: string | null, client: SupabaseClient) {
  const tokens = recoveryTokens(url);
  if (!tokens) throw new Error("Link de recuperação inválido.");
  const { data, error } = await client.auth.setSession(tokens);
  const target = data.session?.user?.id;
  if (error || !target || data.user?.id !== target) throw new Error("Link de recuperação inválido.");
  return makeRecovery(client, target);
}

/**
 * Alternativa ao link: código de 6 dígitos do e-mail de recuperação.
 * Scanners de e-mail consomem o link de uso único antes do usuário clicar;
 * o código só é validado quando a própria pessoa digita no app.
 */
export async function preparePasswordRecoveryByCode(email: string, code: string, client: SupabaseClient) {
  const { data, error } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "recovery" });
  const target = data.session?.user?.id;
  if (error || !target || data.user?.id !== target) throw new Error("Código inválido ou expirado.");
  return makeRecovery(client, target);
}
