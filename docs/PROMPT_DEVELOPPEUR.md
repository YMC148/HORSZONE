# Hors Zone — Brief pour finaliser et mettre en ligne

Bonjour,

Je te confie la fin du projet **Hors Zone**. Le code est complet et testé (bourses RDV et chantiers, abonnement mensuel Stripe, alertes e-mail). Il faut maintenant le **mettre en ligne**, **brancher les comptes** (Supabase, Vercel, Brevo, Stripe) et préparer le **test avec une dizaine d'entreprises**.

Dépôt : https://github.com/YMC148/HORSZONE (branche `main`)

Avant de commencer, lis `README.md` (architecture, état d'avancement, critères d'acceptation) et `docs/DEPLOIEMENT.md` (guide de mise en ligne pas à pas).

---

## 1. Le projet en bref

Hors Zone est une application web installable sur téléphone (PWA), réservée aux professionnels des énergies renouvelables en France : photovoltaïque, pompes à chaleur, batteries. Elle propose deux bourses :

1. **Bourse RDV hors zone** (la priorité). Une entreprise a un rendez-vous client qu'elle ne peut pas honorer parce que c'est trop loin. Elle le publie, et une autre entreprise vérifiée le prend. La prise est atomique : un seul preneur. Les deux entreprises discutent ensuite dans l'application.
2. **Bourse chantiers en sous-traitance**, au forfait : publication, prise, suivi (client informé, en cours, terminé avec photos, accepté).

**Modèle économique :** la plateforme ne touche aucune commission. Les pros s'arrangent entre eux. Hors Zone garantit le sérieux des membres (entreprises vérifiées, justificatifs, radiation en cas de RDV non honoré) et se financera plus tard par un abonnement. **Au lancement, tout est gratuit** (réglage `launch_free_mode = true`). L'abonnement mensuel Stripe est déjà codé : il s'active depuis l'admin quand je le décide.

**Règles métier déjà codées, à ne pas casser :**
- Il faut être une entreprise **vérifiée par l'admin**, avec des justificatifs valides et non expirés, pour prendre un RDV ou un chantier.
- **RDV raté = radiation.** Un RDV peut être déplacé si les deux parties sont d'accord.
- Les RDV ne sont publiables qu'avec l'**origine** du contact et le **consentement** du client (pas de démarchage à froid, conformité RGPD).
- Les coordonnées des clients sont **chiffrées** (AES-256-GCM) et supprimées automatiquement après 90 jours.
- Chantier aidé (MaPrimeRénov', CEE…) en maison individuelle : **sous-traitance de rang 2 autorisée, rang 3 refusée**.
- Chantier : **RGE obligatoire** selon le produit (PV et batterie : QualiPV ou Qualifelec RGE ; PAC : QualiPAC ou Qualibat RGE).
- Un seul administrateur : le propriétaire du projet.

## 2. Stack technique

- **Next.js 16** (App Router, React 19, TypeScript, Tailwind v4). ⚠️ Cette version change pas mal de choses : `middleware` s'appelle `proxy.ts`, les types `PageProps` sont générés par `npx next typegen`… Lis `AGENTS.md` et `node_modules/next/dist/docs/` avant de modifier.
- **Supabase** : Postgres, Auth (connexion par code à 6 chiffres reçu par e-mail), Storage, Realtime. **RLS sur toutes les tables.** Les actions sensibles passent par des fonctions SQL `security definer` (voir `supabase/migrations/`).
- **pg_cron** : expiration des RDV et des chantiers, purge des contacts, alertes d'expiration des justificatifs.
- **Web Push** (clés VAPID) : notifications stockées dans la table `notifications`, envoyées par `/api/cron/push` (cron Vercel déclaré dans `vercel.json`).
- **Paiement** : Stripe (abonnement mensuel). **E-mails d'alerte** : API Brevo.
- **Tests** : Vitest (tests métier, base de données, facturation, e-mails) et Playwright (tests de bout en bout dont abonnement et mobile 360 px). Tout passe sur `main`.
- Hébergement prévu : **Vercel (région Paris, cdg1) + Supabase (région Paris)**. Données en Europe.

Lancer en local :
```bash
npm install
npm run db:start      # Supabase local (Docker requis)
npm run db:reset
npm run seed          # données de démo : 20 entreprises, 50 RDV, 20 chantiers
npm run dev
```
Copie `.env.example` en `.env.local` et remplis-le. Les e-mails de connexion locaux arrivent dans Mailpit (http://localhost:54324).

## 3. Ce que je te demande

### Étape A — Mise en ligne (prioritaire)
Suis `docs/DEPLOIEMENT.md` :
1. Créer le projet **Supabase** en région Paris (eu-west-3) et appliquer les migrations (`supabase db push`). Vérifier que pg_cron est activé et que les tâches planifiées existent.
2. Configurer l'**envoi d'e-mails** (SMTP Brevo ou équivalent) avec le modèle `supabase/templates/code.html` (code à 6 chiffres), pour la connexion **et** l'inscription.
3. Générer **de nouvelles clés de production** : `CONTACTS_ENCRYPTION_KEY` (32 octets en base64), clés VAPID, `CRON_SECRET`. ⚠️ Ne jamais les mettre dans le code ni sur GitHub. Il faut aussi les conserver dans un endroit sûr : si `CONTACTS_ENCRYPTION_KEY` est perdue, les coordonnées clients deviennent illisibles.
4. Déployer sur **Vercel** (région cdg1) avec toutes les variables d'environnement. Vérifier que le cron `/api/cron/push` tourne.
5. Brancher le **nom de domaine** s'il y en a un, puis mettre à jour l'URL du site dans Supabase Auth (Site URL et Redirect URLs).
6. Me créer le compte admin avec `scripts/make-admin.ts` (adapté à la prod), **sans** charger les données de démo en production. Le script `seed` refuse déjà les URL non locales.
7. Tester sur un vrai iPhone et un vrai Android : installation sur l'écran d'accueil, connexion par code, notifications push, publication et prise d'un RDV, discussion.

### Étape B — Activer l'abonnement mensuel (Stripe) — le code est déjà écrit et testé
Ce qui existe : paiement Stripe Checkout (abonnement mensuel, prix TTC réglable dans l'admin, essai gratuit au premier abonnement, codes promo), portail client Stripe (carte, factures, résiliation), webhook signé et idempotent (`src/app/api/stripe/webhook`, `src/lib/billing/`), factures visibles dans l'app, délai de grâce en cas de paiement refusé, notifications, arrêt automatique si l'entreprise est radiée ou supprime son compte, tableau `/admin/abonnements` (revenu mensuel, abonnés, retards). Voir la section « Abonnement mensuel » du `README.md`.

À faire (section 9 de `docs/DEPLOIEMENT.md`) :
1. Créer le compte Stripe **à mon nom**, configurer le webhook (liste des événements dans le guide), le portail client, les factures (mentions légales, TVA via `STRIPE_TAX_RATE_ID`) et les relances automatiques.
2. Tester de bout en bout **en mode test Stripe** sur une préversion Vercel : essai gratuit, paiement, carte refusée (`4000 0000 0000 0341`), résiliation, facture PDF.
3. Ne couper le « mode lancement gratuit » dans l'admin **qu'avec mon accord**.

### Étape C — Alertes par e-mail — code écrit et testé
Nouvelles annonces regroupées (au plus un résumé toutes les 10 min par personne, désactivable dans « Mon compte ») et événements importants (RDV pris/annulé, paiement refusé…). Envoi par l'API Brevo (`src/lib/email/`). À faire : clé `BREVO_API_KEY`, expéditeur authentifié (SPF/DKIM), et appel de `/api/cron/email` toutes les 10 min (section 10 du guide).

### Déjà fait aussi (à vérifier sur de vrais téléphones)
- Formulaire de publication RDV raccourci (détails facultatifs repliés, origine et consentement pré-remplis).
- Filtres repliables dans les fils RDV et chantiers.
- Écran « Comment ça marche » pour les nouveaux inscrits.
- Vérification du SIREN via l'annuaire officiel (raison sociale pré-remplie, entreprise fermée signalée, contrôle affiché dans l'admin).
- Petits défauts d'affichage à 360 px corrigés.

### Plus tard (ne pas faire maintenant)
- Vérification automatique du RGE (annuaire France Rénov' / ADEME).
- Faire valider les **CGU, mentions légales et politique de confidentialité** par un juriste (textes provisoires, à compléter avec l'abonnement : prix, résiliation, remboursement).

## 4. Règles de travail
- Interface **en français**. Code, variables et commentaires **en anglais**.
- **Aucune clé secrète dans le code** : uniquement `.env.local` / Vercel, et `.env.example` tenu à jour.
- Toute nouvelle table : **RLS activée** et politiques écrites. Toute action sensible : fonction SQL avec des messages d'erreur en français.
- Nouvelle migration = nouveau fichier dans `supabase/migrations/`. **Ne jamais modifier une migration déjà appliquée en production.**
- Commits petits et clairs. Avant chaque mise en production : `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, tous au vert.
- Ajouter des tests pour chaque nouvelle fonctionnalité (Vitest pour la base et le métier, Playwright pour les parcours).
- Mobile d'abord : tout doit fonctionner sans défilement horizontal à 360 px de large.

## 5. Ce que j'attends en retour
- L'URL de l'application en ligne.
- La liste des comptes créés (Supabase, Vercel, Brevo, domaine), **à mon nom ou transférés à mon nom**, et l'endroit où sont rangées les clés de production.
- Un court récapitulatif de ce qui a été fait, testé et ce qui reste.
- Un devis et un délai pour les étapes A, B et C.

Merci !
