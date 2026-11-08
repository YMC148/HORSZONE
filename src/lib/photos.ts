import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Short-lived URLs for photos stored in the private "photos" bucket. */
export async function signedPhotoUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.storage.from("photos").createSignedUrls(paths, 3600);
  return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => Boolean(u));
}
