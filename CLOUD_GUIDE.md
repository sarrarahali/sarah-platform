# Déployer NexusDeploy sur Vercel et Railway

**Vercel** sert le frontend React. **Railway** exécute l’API Express et héberge PostgreSQL sur son réseau privé. **GitHub Actions** teste la plateforme, déploie l’API, vérifie sa disponibilité et ses règles CORS, puis déploie le frontend et vérifie `/dashboard`.

Déploiement actuel : [NexusDeploy](https://nexusdeploy-lemon.vercel.app) · [API `/health`](https://nexusdeploy-api-production.up.railway.app/health). Le projet Railway `reliable-unity` utilise le plan Free : ses services peuvent se mettre en veille, donc le premier accès peut prendre plus de temps.

Le service Railway géré ne fournit pas de daemon Docker au conteneur de l’API. Le mode cloud permet de s’inscrire, se connecter, enregistrer des applications et consulter leurs données. Les builds ZIP/Git, les logs et le cycle de vie des conteneurs restent disponibles sur l’installation Docker. Si ces fonctions doivent aussi tourner en ligne, il faut un hôte Docker dédié pour le moteur, ou une intégration de déploiement différente. Ne publiez pas le socket Docker. Vérifiez les [limites du plan Railway](https://railway.com/pricing) avant la soutenance.

## 1. Créer les services

1. **Vercel :** créez un projet Vite pour le contenu de `frontend/`. Avec le workflow fourni, le CLI envoie `frontend/` comme racine de l’archive. Laissez la racine du projet Vercel à `.` et utilisez Node **22.x**. Retenez le domaine de production HTTPS. Le fichier `frontend/vercel.json` permet de recharger directement `/dashboard` et `/app/:id`. Il n’est pas nécessaire de connecter le dépôt GitHub à Vercel : GitHub Actions envoie le code via le CLI.
2. **Railway :** dans un nouveau projet, ajoutez le service **Postgres** et un service vide **API**. Désactivez le proxy TCP public de PostgreSQL s’il est activé. Sur le service API, générez un domaine public et configurez le **Healthcheck Path** sur `/health` (timeout 120 s). Laissez la racine de service à `/` : le workflow envoie `backend/` comme racine.
3. Dans les variables du service **API**, configurez :

   | Variable | Valeur |
   | --- | --- |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (adaptez `Postgres` au nom exact du service ; utilisez l’URL privée) |
   | `JWT_SECRET` | Valeur unique générée avec `node -p "require('node:crypto').randomBytes(32).toString('hex')"` |
   | `FRONTEND_ORIGIN` | Origine de production Vercel, par ex. `https://nexusdeploy.vercel.app`, sans slash final |
   | `DEPLOYMENT_MODE` | `cloud` |
   | `RAILWAY_DOCKERFILE_PATH` | `dockerfile` (le fichier du dépôt porte un nom en minuscules) |

   Railway fournit `PORT` ; l’image écoute sur `0.0.0.0`. PostgreSQL commence avec une base vierge. N’utilisez pas les anciens identifiants AWS.

## 2. Activer le pipeline

Dans **GitHub → Settings → Secrets and variables → Actions**, ajoutez :

| Type | Nom | Valeur |
| --- | --- | --- |
| Secret | `RAILWAY_TOKEN` | Project Token Railway limité à l’environnement de production |
| Secret | `VERCEL_TOKEN` | Jeton Vercel autorisé à déployer le projet |
| Variable | `RAILWAY_SERVICE` | Nom ou ID du service API |
| Variable | `RAILWAY_ENVIRONMENT` | Nom ou ID de l’environnement Railway |
| Variable | `RAILWAY_API_URL` | Domaine HTTPS de l’API, sans slash final |
| Variable | `VERCEL_FRONTEND_URL` | Domaine HTTPS de production Vercel, sans slash final |
| Variable | `VERCEL_ORG_ID` | ID d’équipe/compte Vercel (`orgId` de `.vercel/project.json` après `vercel link` depuis `frontend/`) |
| Variable | `VERCEL_PROJECT_ID` | ID du projet Vercel |
| Variable | `CLOUD_DEPLOY` | `true` pour activer la publication |

N’activez pas en parallèle les déploiements Git automatiques des fournisseurs si GitHub Actions pilote les mises en production. Les PR déclenchent les tests sans utiliser les jetons. Sur `main`, un push ou **Actions → NexusDeploy CI/CD → Run workflow** teste les déploiements Express et Compose, puis publie si `CLOUD_DEPLOY=true`. Le frontend reçoit `VITE_API_BASE_URL` pendant le build. Une fois le pipeline vert, ouvrez le domaine Vercel et vérifiez l’inscription et la connexion.

## DevopsAcademy : corriger l’URL locale

L’ancien historique a pu enregistrer `3308` parce que MySQL apparaissait avant le frontend dans le YAML. Publiez le frontend sur un port libre (par ex. `127.0.0.1:8085:80`) et évitez `3000`, normalement réservé à l’API NexusDeploy. N’exposez pas MySQL sur l’hôte si seul le backend Compose en a besoin. Redéployez le ZIP corrigé : NexusDeploy vérifie désormais qu’un service web répond et utilise ses vrais conteneurs pour les logs et le cycle de vie.

Si le Compose de DevopsAcademy exige `JWT_SECRET` ou d’autres variables via `${VARIABLE:?...}`, fournissez un `.env` propre à **DevopsAcademy**, au même niveau que son fichier Compose dans l’archive de démonstration privée. Les secrets de l’API NexusDeploy ne sont pas transmis au projet Compose. Ne commitez pas le `.env`.
