"use client";

import { useEffect, useState } from "react";
import { Banner, Button } from "@/components/ui";
import { removePushSubscriptionAction, savePushSubscriptionAction, setEmailAlertsAction, setNewListingAlertsAction } from "@/app/(app)/notifications/actions";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

export function PushToggle({ newListings, emailAlerts }: { newListings: boolean; emailAlerts: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState(newListings);
  const [email, setEmail] = useState(emailAlerts);

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("missing key");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      const res = await savePushSubscriptionAction(sub.toJSON(), navigator.userAgent);
      if (res.error) throw new Error(res.error);
      setState("on");
    } catch {
      setError("Impossible d'activer les notifications sur cet appareil. Réessaie, ou vérifie les réglages du navigateur.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushSubscriptionAction(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? <Banner tone="bad" title={error} /> : null}
      {state === "on" ? (
        <div className="flex items-center justify-between gap-3">
          <p>🔔 Notifications activées sur cet appareil.</p>
          <Button variant="ghost" onClick={disable} disabled={busy}>Désactiver</Button>
        </div>
      ) : state === "off" ? (
        <Button onClick={enable} disabled={busy}>{busy ? "Activation…" : "Activer les notifications"}</Button>
      ) : state === "ios-install" ? (
        <Banner tone="wait" title="Sur iPhone, installe d'abord l'app">
          Dans Safari, touche le bouton Partager <span aria-hidden>⬆️</span>, puis « Sur l&apos;écran d&apos;accueil ». Ouvre Hors Zone depuis
          l&apos;icône, puis reviens ici pour activer les notifications.
        </Banner>
      ) : state === "denied" ? (
        <Banner tone="wait" title="Notifications bloquées">
          Tu les as refusées pour ce site. Autorise-les dans les réglages du navigateur (ou de l&apos;app), puis recharge la page.
        </Banner>
      ) : state === "unsupported" ? (
        <p className="text-muted">Ce navigateur ne gère pas les notifications. Utilise Chrome, Safari (iOS 16.4+) ou Firefox à jour.</p>
      ) : null}
      <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4">
        <span>Me prévenir des nouveaux RDV et chantiers dans mes départements</span>
        <input
          type="checkbox"
          checked={alerts}
          onChange={async (e) => {
            setAlerts(e.target.checked);
            await setNewListingAlertsAction(e.target.checked);
          }}
          className="size-6 shrink-0 accent-[var(--brand)]"
        />
      </label>
      <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4">
        <span>Recevoir aussi les nouvelles annonces par e-mail (regroupées)</span>
        <input
          type="checkbox"
          checked={email}
          disabled={!alerts}
          onChange={async (e) => {
            setEmail(e.target.checked);
            await setEmailAlertsAction(e.target.checked);
          }}
          className="size-6 shrink-0 accent-[var(--brand)]"
        />
      </label>
    </div>
  );
}
