import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { signedPhotoUrls } from "@/lib/photos";
import { PageTitle } from "@/components/ui";
import { CrewProfileForm } from "./form";

export const metadata: Metadata = { title: "Profil d'équipe" };

export default async function CrewProfileEdit() {
  const viewer = await requireMember();
  if (viewer.company.type !== "equipe_pose") redirect("/compte");
  const supabase = await createClient();
  const { data: p } = await supabase.from("crew_profiles").select("*").eq("company_id", viewer.company.id).maybeSingle();
  const paths = p?.photo_paths ?? [];
  const urls = await signedPhotoUrls(paths);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Visible par les installateurs. Un profil complet reçoit plus de propositions.">Profil d&apos;équipe</PageTitle>
      <CrewProfileForm
        companyId={viewer.company.id}
        initial={{
          installers: p?.installers_count ?? 2,
          vehicles: p?.vehicles_count ?? 1,
          jobTypes: p?.job_types ?? [],
          certifications: p?.certifications ?? "",
          description: p?.description ?? "",
          photos: paths.map((path, i) => ({ path, url: urls[i] ?? "" })),
        }}
      />
    </div>
  );
}
