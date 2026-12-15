import { SavedPartnerIds, SavedPartnerSchema } from "@exchange/shared";
import { supabase } from "./supabase";

export async function listSavedPartners(): Promise<string[]> {
  const { data, error } = await supabase.rpc("list_saved_partners");
  if (error) throw error;
  return SavedPartnerIds.parse(data);
}

export async function setSavedPartner(id: string, saved: boolean): Promise<void> {
  const args = SavedPartnerSchema.parse({ p_partner: id, p_saved: saved });
  const { error } = await supabase.rpc("set_saved_partner", args);
  if (error) throw error;
}
