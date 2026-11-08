import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/session";
import { Banner, Button, Card, PageTitle } from "@/components/ui";
import { CompanyForm } from "./company-form";
import { acceptInvitationAction } from "./actions";

export const metadata: Metadata = { title: "Inscription" };

export default async function SignupPage({ searchParams }: PageProps<"/inscription">) {
  const viewer = await requireViewer();
  if (viewer.company) redirect("/rdv");
  const { erreur } = await searchParams;

  const supabase = await createClient();
  const [{ data: invitations }, { data: terms }] = await Promise.all([
    supabase.rpc("my_invitations"),
    supabase.from("app_settings").select("value").eq("key", "terms_version").single(),
  ]);
  const termsVersion = String(terms?.value ?? "");

  return (
    <main className="mx-auto max-w-xl px-4 py-6 pb-16">
      <PageTitle sub="2 minutes. Ensuite tu ajoutes tes justificatifs et on vérifie ton entreprise.">
        Ton entreprise
      </PageTitle>

      {erreur ? (
        <div className="mb-4">
          <Banner tone="bad" title={String(erreur)} />
        </div>
      ) : null}

      {invitations && invitations.length > 0 ? (
        <section className="mb-6 flex flex-col gap-3">
          {invitations.map((inv) => (
            <Card key={inv.id}>
              <p className="font-semibold">{inv.company_name} t&apos;a invité.</p>
              <p className="mt-1 text-muted">Rejoins l&apos;entreprise pour utiliser son compte.</p>
              <form action={acceptInvitationAction} className="mt-3 flex flex-col gap-3">
                <input type="hidden" name="invitation" value={inv.id} />
                <input type="hidden" name="termsVersion" value={termsVersion} />
                <label className="flex items-start gap-3">
                  <input type="checkbox" required className="mt-1 size-5 accent-[var(--brand)]" />
                  <span>
                    J&apos;accepte les{" "}
                    <a href="/cgu" target="_blank" className="underline">
                      CGU
                    </a>
                    .
                  </span>
                </label>
                <Button type="submit">Rejoindre {inv.company_name}</Button>
              </form>
            </Card>
          ))}
          <p className="text-center text-muted">ou crée une nouvelle entreprise :</p>
        </section>
      ) : null}

      <CompanyForm termsVersion={termsVersion} defaultName={viewer.profile?.full_name ?? ""} />
    </main>
  );
}
