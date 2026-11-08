"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, inputClass } from "@/components/ui";

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      setError("Cette adresse e-mail n'a pas l'air correcte. Vérifie-la.");
      return;
    }
    setBusy(true);
    const { error } = await createClient().auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) {
      setError(
        error.status === 429
          ? "Trop de demandes. Attends une minute avant de redemander un code."
          : "Impossible d'envoyer le code. Vérifie ton adresse et réessaie.",
      );
      return;
    }
    setEmail(clean);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error } = await createClient().auth.verifyOtp({ email, token: code.trim(), type: "email" });
    if (error) {
      setBusy(false);
      setError("Code incorrect ou expiré. Vérifie les 6 chiffres ou demande un nouveau code.");
      return;
    }
    router.replace("/rdv");
    router.refresh();
  }

  if (step === "email") {
    return (
      <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
        <Field label="Ton e-mail pro" htmlFor="email" error={error ?? undefined}>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            className={inputClass}
            placeholder="prenom@entreprise.fr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? "Envoi…" : "Recevoir mon code"}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
      <Field
        label="Code reçu par e-mail"
        htmlFor="code"
        hint={<>Envoyé à {email}. Regarde aussi dans les spams.</>}
        error={error ?? undefined}
      >
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          autoFocus
        />
      </Field>
      <Button type="submit" disabled={busy || code.length !== 6}>
        {busy ? "Vérification…" : "Me connecter"}
      </Button>
      <Button type="button" variant="ghost" onClick={() => { setStep("email"); setCode(""); setError(null); }}>
        Changer d&apos;e-mail ou renvoyer un code
      </Button>
    </form>
  );
}
