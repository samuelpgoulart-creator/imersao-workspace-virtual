import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { avatarEditSchema } from "@/modules/identity/avatar";

export const saveMyAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => avatarEditSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("save_my_avatar", { _display_name: data.displayName, _config: data.config });
    if (error) throw new Error("Não foi possível salvar o avatar. Tente novamente.");
    const { data: row, error: readError } = await context.supabase.from("profiles").select("display_name, appearance_key, avatar_config, updated_at").eq("id", context.userId).single();
    if (readError || !row) throw new Error("Não foi possível confirmar o avatar salvo.");
    return row;
  });