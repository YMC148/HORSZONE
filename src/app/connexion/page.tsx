import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: PageProps<"/connexion">) {
  const { compte } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-4 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-wide.jpg" alt="Hors Zone — Énergie & transition" className="w-full rounded-2xl" />
      {compte === "supprime" ? (
        <p role="status" className="rounded-2xl border border-brand/60 bg-brand/10 p-4">Ton compte a été supprimé. Merci d&apos;avoir utilisé Hors Zone.</p>
      ) : null}
      <div>
        <h1 className="text-2xl font-bold">Les RDV et chantiers hors zone, entre pros vérifiés.</h1>
        <p className="mt-2 text-muted">Entre ton e-mail : on t&apos;envoie un code à 6 chiffres. Pas de mot de passe.</p>
      </div>
      <LoginForm />
      <p className="text-center text-sm text-muted">
        <a className="underline" href="/cgu">CGU</a> · <a className="underline" href="/confidentialite">Confidentialité</a> ·{" "}
        <a className="underline" href="/mentions-legales">Mentions légales</a>
      </p>
    </main>
  );
}
