# Hors Zone

Bourse B2B des RDV et chantiers « hors zone » pour la filière EnR (PV, PAC, batterie).
Next.js (App Router) + TypeScript + Tailwind · Supabase (Postgres, Auth, Storage, Realtime) · PWA.

## État

| Étape | Contenu | Statut |
|---|---|---|
| 1. Fondations | PWA, connexion par code e-mail, entreprises, membres, justificatifs, back-office de vérification | ✅ |
| 2. Bourse RDV | publication, fil temps réel, prise atomique, coordonnées chiffrées, messagerie, signalements | ✅ |
| 3. Bourse Chantiers | publication, règles RGE et rang de sous-traitance, profils et disponibilités des équipes, prise atomique, suivi avec photos | ✅ |
| 4. Abonnement | V1 gratuite (mode lancement) ; emplacement prêt pour Stripe (`subscriptions`, `stripe_events`) | ⏸ reporté |
| 5. Confiance et rétention | notifications (app + push), alertes d'expiration, note de fiabilité, effacement 90 j | ✅ |
| 6. Finitions, RGPD, démo, déploiement | | à faire |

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
  (mode lancement gratuit activé, ou abonnement actif). Brancher Stripe = écrire dans `subscriptions` depuis le webhook.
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
  (entreprise vérifiée + tous les justificatifs validés et non expirés ; l'abonnement s'ajoute à l'étape 4).
- `src/lib/session.ts` — utilisateur connecté et son entreprise.
- `src/lib/verification/` — emplacement prévu pour la vérification automatique SIREN / RGE (manuelle en V1).
- `src/proxy.ts` — rafraîchit la session et renvoie les visiteurs non connectés vers `/connexion`.

## Déploiement (Vercel + Supabase)

Détaillé à l'étape 6. En résumé : projet Supabase en région UE (Paris), `npx supabase db push`,
modèle d'e-mail « Magic Link » avec `{{ .Token }}`, variables d'environnement dans Vercel, région Vercel `cdg1`.
