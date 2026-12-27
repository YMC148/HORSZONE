# Hors Zone

Bourse B2B des RDV et chantiers « hors zone » pour la filière EnR (PV, PAC, batterie).
Next.js (App Router) + TypeScript + Tailwind · Supabase (Postgres, Auth, Storage, Realtime) · PWA.

## État

| Étape | Contenu | Statut |
|---|---|---|
| 1. Fondations | PWA, connexion par code e-mail, entreprises, membres, justificatifs, back-office de vérification | ✅ |
| 2. Bourse RDV | publication, fil temps réel, prise atomique, coordonnées chiffrées, messagerie, signalements | ✅ |
| 3. Bourse Chantiers | publication, règles RGE et rang de sous-traitance, profils et disponibilités des équipes, prise atomique, suivi avec photos | ✅ |
| 4. Abonnement | abonnement mensuel Stripe (Checkout, essai gratuit, espace client, factures dans l'app, délai de grâce, tableau admin) ; mode lancement gratuit activable | ✅ |
| 7. Améliorations | formulaire RDV court (pré-rempli), filtres repliables, « Comment ça marche », SIREN vérifié via l'annuaire officiel, alertes e-mail regroupées (Brevo) | ✅ |
| 5. Confiance et rétention | notifications (app + push), alertes d'expiration, note de fiabilité, effacement 90 j | ✅ |
| 6. Finitions | pages légales provisoires, export et suppression RGPD, démo (20 entreprises, 50 RDV, 20 chantiers), guide de déploiement | ✅ |

## Lancer en local

Prérequis : Node 20+, Docker.

```bash
npm install
npx supabase start          # base locale + e-mails de test (Mailpit)
cp .env.example .env.local  # puis colle les clés affichées par `npx supabase status`
npm run db:reset            # applique les migrations + données de démo
npm run dev                 # http://localhost:3000
```

Connexion : saisis un e-mail, le code à 6 chiffres arrive dans Mailpit (http://127.0.0.1:54324).

Comptes de démo : `admin@horszone.test` (admin), `regie@horszone.test`, `commercial@horszone.test`,
`installateur2@horszone.test`, `pose2@horszone.test` (vérifiés, RGE QualiPV pour les deux derniers),
`installateur@horszone.test` (documents à contrôler), `pose@horszone.test` (sans documents).

Donner les droits admin à un compte existant : `npm run make-admin -- email@exemple.fr`

## Tests

```bash
npm test                    # logique + sécurité de la base (RLS), sur la base locale
npm run build && npm run test:e2e   # parcours complet dans un navigateur, écran 360 px
```

## Variables d'environnement

Voir `.env.example`. `SUPABASE_SERVICE_ROLE_KEY` est réservée au serveur et ne doit jamais être exposée.

## Architecture

- **Coordonnées des clients** : chiffrées par le serveur (AES-256-GCM, clé `CONTACTS_ENCRYPTION_KEY`), stockées
  dans `appointment_contacts`, lisibles uniquement par le publieur et le preneur, supprimées 90 jours après le RDV
  (tâche planifiée `pg_cron`). **Garde la clé en lieu sûr : la perdre rend les coordonnées existantes illisibles.**
- **Prise d'un RDV** : `claim_appointment()` verrouille la ligne (`SELECT … FOR UPDATE`) et un index unique interdit
  deux prises actives ; testé avec 5 pros qui cliquent en même temps.
- **Chantiers** : `publish_job()` refuse un chantier aidé en maison individuelle si le preneur serait au rang 3 ou plus ;
  `claim_job()` exige un RGE validé et non expiré couvrant le type de pose (`rge_covers()`) pour tout chantier aidé.
  L'équipe ne peut démarrer qu'après que le donneur d'ordre a confirmé avoir informé son client de la sous-traitance.
- **Accès** : `company_can_claim()` = entreprise vérifiée + justificatifs valides + `company_has_access()`
  (mode lancement gratuit activé, ou abonnement actif / en essai, ou paiement en retard dans le délai de grâce).
- **Notifications** : créées par des triggers Postgres (nouvelle annonce dans tes départements, prise, message,
  vérification, document refusé, signalement pour l'admin), affichées dans l'app (cloche) et envoyées en Web Push
  par `src/lib/push.ts` juste après chaque action, et chaque jour par `/api/cron/push` (Vercel Cron, `CRON_SECRET`).
  Sur iPhone, le push ne marche qu'une fois l'app ajoutée à l'écran d'accueil (iOS 16.4+) : l'écran « Mon compte » l'explique.
- **Tâches planifiées (pg_cron)** : RDV expirés (5 min), chantiers expirés, effacement des coordonnées à 90 jours,
  alertes de justificatifs qui expirent dans 30 jours (une seule fois par document).
- **Fiabilité** : `company_reliability()` = affaires menées à bien / (menées à bien + signalements sanctionnés),
  affichée à partir de 3 résultats connus.
- **Signalements** : aucune sanction automatique ; l'admin décide (avertissement, suspension, radiation).

- `supabase/migrations/` — schéma, règles d'accès (RLS sur toutes les tables), fonctions métier.
  Les décisions sensibles (création d'entreprise, validation, droit de prise) sont des fonctions Postgres :
  elles s'appliquent même si quelqu'un appelle l'API directement.
- `company_can_claim()` — seule source de vérité du droit de prendre un RDV/chantier
  (entreprise vérifiée + tous les justificatifs validés et non expirés + accès : gratuit ou abonnement).
- `src/lib/session.ts` — utilisateur connecté et son entreprise.
- `src/lib/verification/` — contrôle SIREN via l'API Recherche d'entreprises (suggestion pour l'admin ; la décision reste manuelle). RGE : contrôle manuel.
- `src/lib/billing/` — synchronisation Stripe → base (`applyStripeEvent`, idempotent), libellés, résiliation.
- `src/lib/email/` — alertes e-mail regroupées (une par personne, 10 min minimum entre deux résumés d'annonces).
- `src/proxy.ts` — rafraîchit la session et renvoie les visiteurs non connectés vers `/connexion`.

## Déploiement (Vercel + Supabase)

Guide pas à pas, pour un non-développeur : **[docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md)**.

## Abonnement mensuel (Stripe)

- **Paiement** : `/compte/abonnement` → Stripe Checkout (abonnement mensuel, prix TTC réglé dans l'admin, essai gratuit
  au premier abonnement, codes promo, n° de TVA client). Seul le responsable de l'entreprise peut payer.
- **Gestion** : bouton « Gérer mon abonnement » → portail client Stripe (carte, factures PDF, résiliation).
- **Webhook** : `POST /api/stripe/webhook` (signature vérifiée) → `applyStripeEvent()` recopie abonnements et factures
  dans `subscriptions` / `subscription_invoices`. Chaque événement n'est appliqué qu'une fois (`stripe_events`).
  Événements à cocher dans Stripe : `checkout.session.completed`, `customer.subscription.created|updated|deleted|paused|resumed`,
  `invoice.created|finalized|paid|payment_failed|voided|marked_uncollectible`.
- **Accès** : actif ou en essai → accès ; paiement refusé → accès conservé pendant le délai de grâce (réglage admin, 7 j par défaut).
- **Notifications** : abonnement actif, paiement refusé, résiliation programmée, fin d'abonnement (et l'admin est prévenu).
- **Radiation / suppression de compte** : l'abonnement Stripe est arrêté automatiquement.
- **Admin** : `/admin/abonnements` (revenu mensuel récurrent, encaissé du mois, abonnés, retards) ; `/admin/reglages`
  (mode gratuit, prix, durée d'essai, délai de grâce). Un changement de prix ne s'applique qu'aux nouveaux abonnés.
- Sans clés Stripe, la page indique que le paiement ouvrira bientôt : garder le mode gratuit activé.

## Critères d'acceptation

| Critère | État | Preuve |
|---|---|---|
| Deux comptes cliquent « Je prends » en même temps : un seul gagne, l'autre n'est pas débité | ✅ (pas de débit : app gratuite) | `tests/db/appointments.test.ts` (5 preneurs × 5 tours), `tests/db/jobs.test.ts` |
| Un compte non vérifié ne peut rien prendre, même via l'API | ✅ | `appointments.test.ts`, `jobs.test.ts`, e2e `rdv.spec.ts`, `chantiers.spec.ts` |
| Un RDV sans origine ou sans preuve de consentement ne peut pas être publié | ✅ | `appointments.test.ts`, e2e `rdv.spec.ts` |
| Un chantier aidé ne peut pas être pris sans RGE valide, même via l'API | ✅ | `jobs.test.ts`, e2e `chantiers.spec.ts` |
| Un 3e rang sur un chantier aidé en maison individuelle est refusé avec un message clair | ✅ | `jobs.test.ts`, `domain.test.ts`, e2e `chantiers.spec.ts` |
| Coordonnées invisibles avant la prise, supprimées 90 jours après le RDV | ✅ | `appointments.test.ts` |
| Mode lancement gratuit activable depuis l'admin sans redéploiement | ✅ | `foundations.test.ts` |
| Un webhook Stripe reçu deux fois ne crédite qu'une fois | ✅ | `tests/db/billing.test.ts`, e2e `abonnement.spec.ts` (signature vérifiée, faux webhook refusé) |
| Installable sur iPhone et Android, utilisable en 360 px | ✅ en test automatisé ; à confirmer sur de vrais téléphones | e2e `mobile.spec.ts`, manifest + service worker |
| README : installation, variables, déploiement, Stripe | ✅ | ce fichier + `docs/DEPLOIEMENT.md` |
