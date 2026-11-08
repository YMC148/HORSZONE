# Mettre Hors Zone en ligne — guide pas à pas

Durée : environ 1 h la première fois. Coût de départ : 0 € (offres gratuites), puis voir « Coûts » en bas.

Tu vas créer 3 comptes : **GitHub** (garde le code), **Supabase** (base de données, connexion, fichiers),
**Vercel** (héberge l'application). Plus un service d'envoi d'e-mails (**Brevo**), indispensable pour les codes de connexion.

---

## 1. GitHub : sauvegarder le code

1. Crée un compte sur https://github.com.
2. Bouton **New repository** → nom `horszone` → **Private** → **Create repository**.
3. Envoie le lien du dépôt (ex. `https://github.com/ton-nom/horszone`) à ton développeur ou à Claude :
   le code y sera poussé.

## 2. Supabase : la base de données

1. Crée un compte sur https://supabase.com → **New project**.
   - Nom : `horszone`
   - Mot de passe de la base : génère-le et **garde-le dans un gestionnaire de mots de passe**.
   - Région : **West EU (Paris)** — les données restent en France.
2. Une fois le projet créé : **Project Settings → API**. Note :
   - `Project URL` → servira pour `NEXT_PUBLIC_SUPABASE_URL`
   - la clé `anon` / `publishable` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - la clé `service_role` / `secret` → `SUPABASE_SERVICE_ROLE_KEY` (**secrète, ne la partage jamais**)
3. Installer le schéma de la base (à faire depuis un ordinateur avec le code, une seule fois) :

   ```bash
   npx supabase login
   ```

   ```bash
   npx supabase link --project-ref TON_REF_DE_PROJET
   ```

   ```bash
   npx supabase db push
   ```

   `TON_REF_DE_PROJET` est la partie `xxxx` de `https://xxxx.supabase.co`.
4. **Authentication → Sign In / Providers → Email** : activé. Laisse « Confirm email » activé.
5. **Authentication → Email Templates → Magic Link** (et **Confirm signup**) : remplace le contenu par celui du
   fichier `supabase/templates/code.html` (il affiche le code à 6 chiffres), sujet : `Ton code de connexion Hors Zone`.
6. **Authentication → URL Configuration** :
   - Site URL : `https://ton-domaine.fr` (ou l'adresse Vercel au début)
   - Redirect URLs : ajoute `https://ton-domaine.fr/**`
7. **Database → Extensions** : vérifie que `pg_cron` est activé (la migration l'active ; sinon active-le à la main
   et relance `npx supabase db push`).

## 3. Brevo : envoyer les e-mails de connexion

Sans cette étape, Supabase n'envoie que **quelques e-mails par heure** : les utilisateurs ne recevraient pas leur code.

1. Crée un compte sur https://www.brevo.com (gratuit jusqu'à 300 e-mails / jour).
2. Ajoute et vérifie ton domaine (Brevo te donne des lignes DNS à copier chez ton hébergeur de domaine).
3. **SMTP & API → SMTP** : note le serveur, le port, l'identifiant et la clé SMTP.
4. Dans Supabase : **Project Settings → Authentication → SMTP Settings → Enable custom SMTP** :
   - Expéditeur : `noreply@ton-domaine.fr`, nom : `Hors Zone`
   - Hôte, port, identifiant, mot de passe : ceux de Brevo.
5. **Authentication → Rate Limits** : monte « emails per hour » à 100 ou plus.

## 4. Les clés secrètes de l'application

Sur ton ordinateur, génère-les une fois et **garde-les dans ton gestionnaire de mots de passe** :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

→ c'est `CONTACTS_ENCRYPTION_KEY`. **Si tu la perds, les coordonnées clients déjà enregistrées deviennent illisibles.**
Ne la change jamais une fois l'app lancée.

```bash
npx web-push generate-vapid-keys
```

→ `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Public Key) et `VAPID_PRIVATE_KEY` (Private Key), pour les notifications.

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

→ `CRON_SECRET`.

## 5. Vercel : mettre l'application en ligne

1. Crée un compte sur https://vercel.com avec ton compte GitHub.
2. **Add New → Project** → choisis le dépôt `horszone` → **Import**.
3. Avant de cliquer sur Deploy, ouvre **Environment Variables** et ajoute :

   | Nom | Valeur |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL de Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé anon / publishable |
   | `SUPABASE_SERVICE_ROLE_KEY` | clé service_role / secret |
   | `NEXT_PUBLIC_SITE_URL` | `https://ton-domaine.fr` |
   | `CONTACTS_ENCRYPTION_KEY` | étape 4 |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | étape 4 |
   | `VAPID_PRIVATE_KEY` | étape 4 |
   | `VAPID_SUBJECT` | `mailto:contact@ton-domaine.fr` |
   | `CRON_SECRET` | étape 4 |

4. **Deploy**. L'app tourne en région Paris (`cdg1`, fichier `vercel.json`).
5. **Settings → Domains** : ajoute `ton-domaine.fr` et suis les instructions DNS.
6. La tâche quotidienne des notifications (`/api/cron/push`) est déclarée dans `vercel.json` : rien à faire.

## 6. Devenir administrateur

1. Ouvre l'app en ligne et connecte-toi une première fois avec ton e-mail.
2. Dans Supabase : **SQL Editor** → colle et exécute (avec ton e-mail) :

   ```sql
   update public.profiles set is_admin = true where email = 'ton-email@exemple.fr';
   ```

3. Recharge l'app : le bouton **Admin** apparaît en haut.

Ne charge **pas** les données de démonstration en production (le script refuse de toute façon une base distante).

## 7. Vérifications avant d'ouvrir aux utilisateurs

- [ ] Connexion avec un e-mail réel : le code arrive en moins d'une minute.
- [ ] Sur iPhone : Safari → Partager → « Sur l'écran d'accueil », puis ouvrir l'app depuis l'icône, puis
      « Mon compte » → « Activer les notifications ». Publier un RDV de test depuis un autre compte : la notification arrive.
- [ ] Sur Android (Chrome) : « Installer l'application », puis même test.
- [ ] Inscription d'une entreprise test, envoi des justificatifs, validation dans l'admin.
- [ ] Réglages admin : le **mode lancement gratuit** est activé.
- [ ] Textes légaux relus et validés par un avocat (bandeau « provisoire » à retirer ensuite dans `src/components/legal-page.tsx`).
- [ ] Mentions légales complétées (société, SIREN, adresse, hébergeurs : Vercel Inc. et Supabase Inc.).

## 8. Mettre à jour l'application

Chaque modification poussée sur GitHub (branche principale) est mise en ligne automatiquement par Vercel.
Si elle contient un nouveau fichier dans `supabase/migrations/`, lance aussi `npx supabase db push` (étape 2.3).

## Coûts (à vérifier sur les sites, les prix évoluent)

- Supabase : gratuit pour démarrer ; l'offre Pro (environ 25 $/mois) devient utile pour les sauvegardes quotidiennes
  et quand le projet grossit. **Un projet gratuit inactif 7 jours est mis en pause.**
- Vercel : gratuit pour démarrer (offre Hobby, usage non commercial) ; l'offre Pro (environ 20 $/mois) est requise
  pour un usage commercial.
- Brevo : gratuit jusqu'à 300 e-mails/jour.
- Nom de domaine : environ 10 à 15 €/an.

## Plus tard : l'abonnement Stripe

L'emplacement est prêt (tables `subscriptions` et `stripe_events`, règle `company_has_access()`).
Il restera à créer le compte Stripe, les produits, la page de paiement et le webhook, puis à couper le mode gratuit dans l'admin.
