# 📋 Guide de Démonstration et Documentation Technique
## Projet : Sarah Platform (Mini Heroku Clone / PaaS DevOps)

> Ce document résume l'architecture technique, les instructions de démarrage et le scénario complet de démonstration pour la soutenance / le rapport de stage.

## Parcours de soutenance — gratuit, sur votre ordinateur

**Avant la séance, avec Internet :** ouvrez Docker Desktop, lancez `docker pull nginx:alpine`, puis `docker compose up -d prometheus alertmanager grafana`. Sur Windows, lancez `./start.ps1` depuis PowerShell pour démarrer NexusDeploy et générer les ZIP. Les jours suivants, réutilisez le même dossier, conservez le volume PostgreSQL et lancez les mêmes services. Une fois les images et les dépendances téléchargées, ne faites pas de `docker compose down -v` ni de nettoyage d’images avant la soutenance.

| Temps | Démonstration | Résultat à montrer |
| --- | --- | --- |
| 0:00–0:45 | Ouvrez [le tableau de bord local](http://localhost:5173/dashboard), inscrivez-vous et connectez-vous avec un compte de démonstration. | Les formulaires ZIP et Git sont visibles. |
| 0:45–1:15 | Chargez `samples/sample-05-broken.zip`. | Le déploiement échoue avant le build ; l’historique explique que `package.json` est invalide. |
| 1:15–2:15 | Dans la même application, redéployez `samples/sample-02-node.zip` et ouvrez l’URL publiée. | Une vraie API Express répond. Affichez les diagnostics de build, les logs en direct et les métriques. Si Internet est indisponible, utilisez `samples/sample-04-offline-compose.zip` : Nginx démarre à partir de l’image locale, sans téléchargement. |
| 2:15–3:00 | Importez `https://github.com/docker/welcome-to-docker` dans une **nouvelle** application. Faites cette étape à l’avance pour l’enregistrement. | L’historique montre le clonage et le build, puis le site répond. Le clonage nécessite Internet : gardez une vidéo et le déploiement déjà lancé en secours. |
| 3:00–4:00 | Dans la fiche de l’application, cliquez sur **Ouvrir le tableau de bord Grafana**. Attendez environ 15 secondes pour l’import et les premières mesures. Revenez dans NexusDeploy pour arrêter et redémarrer l’application. | Le tableau dédié affiche le CPU et la mémoire par conteneur. Il est aussi disponible dans le dossier **NexusDeploy Applications** de Grafana. |

**Vérification avant le jour J :** coupez le Wi-Fi après avoir préparé la machine et refaites le parcours ZIP avec `sample-04-offline-compose.zip`. Gardez l’application Git déjà déployée. Le site Vercel peut servir à présenter l’accès public, mais seuls le tableau de bord local et son moteur Docker gèrent les conteneurs dans cette configuration.

### Refaire la démo DevopsAcademy sur un autre PC

Installez **Git**, **Node.js 22.12+** et **Docker Desktop** (conteneurs Linux), puis ouvrez Docker Desktop. Dans PowerShell :

```powershell
git clone https://github.com/sarrarahali/sarah-platform.git
cd sarah-platform
.\start.ps1
node scripts/prepare-devopsacademy.cjs
```

Si le dépôt est déjà cloné, lancez `git pull --ff-only` sur `main` au lieu de `git clone`. Internet est nécessaire pour préparer la machine, télécharger la révision de DevopsAcademy et effectuer le premier build.

1. Ouvrez [NexusDeploy en local](http://localhost:5173/dashboard) et créez votre compte sur ce PC. Les comptes et déploiements locaux ne sont pas copiés par Git.
2. Cliquez sur **Déployer via ZIP** puis sélectionnez `samples/DevopsAcademy-Fresh-Demo.zip`. Le script inclut un `JWT_SECRET` et des identifiants MySQL générés pour cette archive : aucune variable à saisir. Gardez le ZIP en local.
3. Ouvrez [DevopsAcademy](http://localhost:8086) après le déploiement. Les ports `8086` (frontend) et `5003` (API) doivent être libres. La base MySQL est interne au projet Compose.
4. Depuis la fiche du projet, ouvrez **Logs en direct** puis **Ouvrir le tableau de bord Grafana** (`admin` / `admin` par défaut sur une nouvelle installation locale). Attendez quelques secondes pour les premières mesures.

### Refaire la démo SparkFlix depuis GitHub

1. Dans [NexusDeploy en local](http://localhost:5173/dashboard), créez une nouvelle application avec **Déployer depuis GitHub** et utilisez `https://github.com/Azizkh07/Spark-Flix`.
2. Attendez le succès dans **Historique des déploiements**, puis ouvrez le lien de l’application : [localhost:8090](http://localhost:8090). Le port `5000` sert l’API ; `/api/health` répond, mais `/` n’est pas une page web. Laissez les ports `8090`, `5000`, `8081`, `8082`, `7077` et `4040` libres pour ce projet.
3. Ouvrez **Ouvrir le tableau de bord Grafana** dans la fiche de cette nouvelle application. NexusDeploy crée son tableau avec l’ID attribué sur ce PC.

---

## 🏗️ 1. Architecture Système

La plateforme implémente une architecture découplée et orientée conteneurs conforme au cahier des charges :

```
+--------------------------------------------------------------------------+
|                               FRONTEND                                   |
|                     React + Vite (port 5173)                            |
+--------------------------------------------------------------------------+
                                     │  (REST API & EventSource SSE)
                                     ▼
+--------------------------------------------------------------------------+
|                             BACKEND API                                  |
|                 Node.js + Express (Port 3000)                            |
|                                                                          |
|  ┌───────────────────┐  ┌───────────────────┐  ┌──────────────────────┐  |
|  │  Auth & JWT       │  │ Project Detector  │  │ Dynamic Docker Engine│  |
|  └───────────────────┘  └───────────────────┘  └──────────────────────┘  |
+--------------------------------------------------------------------------+
            │                                             │
            ▼                                             ▼
+──────────────────────────+             +─────────────────────────────────+
|     POSTGRESQL (DB)      |             |          DOCKER HOST            |
| Service Compose `db`    |             |  Conteneurs applicatifs         |
| Tables: users, apps,     |             |  Ports locaux attribués par Docker |
| deployments              |             |  Streaming logs & Docker stats  |
+──────────────────────────+             +─────────────────────────────────+
```

---

## 🚀 2. Démarrage Rapide

### Option A : Sous Windows
Assurez-vous que **Docker Desktop** est ouvert et en cours d'exécution, puis lancez PowerShell :
```powershell
.\start.ps1
```

### Option B : Sous Linux / macOS
```bash
bash start.sh
```

Le script démarre automatiquement :
1. Le service PostgreSQL `db`, avec un volume persistant et un port lié à `127.0.0.1`
2. L'API Backend Node.js sur `http://localhost:3000`
3. L'application Frontend React sur `http://localhost:5173`

Avant le passage, contrôlez `http://127.0.0.1:3000/health` puis lancez `node scripts/smoke-demo.cjs` depuis la racine. Le test déploie l’exemple Express et vérifie notamment ses logs, ses métriques et son redéploiement. `node scripts/smoke-git.cjs` déploie un exemple GitHub public et vérifie son URL. Ouvrez **http://localhost:5173** pour montrer les deux parcours : le domaine Vercel ne dispose pas de moteur Docker. Gardez un déploiement prêt à montrer en secours et préchauffez les images avant la séance.

---

## 🧪 3. Scénario de Démonstration Pas-à-Pas (Démo Jury)

Des applications d'exemple prêtes à être déployées sont disponibles dans le dossier `samples/` :
* `samples/sample-01-static.zip` : Site web HTML5 statique (détection Nginx).
* `samples/sample-02-node.zip` : API Node.js / Express avec route `/health`.
* `samples/sample-03-python.zip` : Application Python Flask.

### Étape 1 : Inscription et Authentification Sécurisée
1. Ouvrez `http://localhost:5173`.
2. Cliquez sur **S’inscrire** et créez un compte fictif avec un mot de passe unique.
3. Sur l’écran de connexion, identifiez-vous pour ouvrir une session JWT et accéder au tableau de bord.

### Étape 2 : Déploiement via Archive ZIP
1. Dans le Dashboard, sous **Create application** :
   * Nom : `demo-node-api`
   * Fichier : sélectionnez `samples/sample-02-node.zip`
   * Cliquez sur **Create & deploy**.
2. Observez le statut passer de `building` à `running`.
3. Cliquez sur **Details** :
   * **URL d'accès** : Cliquez sur le lien local généré et ouvrez `/health` pour montrer que votre API répond.
   * **Stack détectée** : Observez le badge `⚡ Backend: Express.js` identifié automatiquement.

### Étape 3 : Monitoring et Logs en Temps Réel
1. Sur la page de détails de l'application :
   * **Logs en temps réel** : Le terminal affiche les sorties du conteneur via SSE (`docker logs -f`).
   * **Métriques système** : Les compteurs CPU et Mémoire se mettent à jour en direct (`docker stats`).
   * **Historique des déploiements** : La liste complète des builds et leur statut.

### Étape 4 : Variables d'Environnement (.env)
1. Dans la section **Variables d'environnement (.env)** :
   * Ajoutez la clé `CUSTOM_MESSAGE` avec la valeur `Mon Message Personnalisé`.
   * Cliquez sur **+ Ajouter**.
2. Sélectionnez de nouveau `samples/sample-02-node.zip` et cliquez sur **Redéployer le ZIP**.
3. Attendez le succès dans l’historique, puis ouvrez la nouvelle URL pour voir le message. Docker recrée le conteneur pour appliquer ses variables ; un simple redémarrage ne les modifie pas.

### Étape 5 : Contrôle du Cycle de Vie du Conteneur
1. Cliquez sur **⏹ Arrêter** : le conteneur Docker passe en état `STOPPED`.
2. Cliquez sur **▶ Démarrer** : le conteneur redémarre instantanément.
3. Retournez au Dashboard et cliquez sur **Delete** : l'application ainsi que ses conteneurs Docker associés sont automatiquement et proprement détruits.

---

## 🎤 4. Pitch et déroulé (5 minutes)

> « NexusDeploy transforme une archive de code en application accessible. La plateforme détecte la stack, construit une image et déploie le conteneur. Depuis le même tableau de bord, je peux diagnostiquer un déploiement avec l’historique, les logs et les métriques. »

1. **45 s — Problème et architecture :** React → Express → PostgreSQL pour l’état ; Docker pour l’exécution.
2. **2 min — Démo :** déployez Express, montrez le badge de détection, ouvrez `/health`, puis montrez les logs et CPU/RAM.
3. **1 min — Exploitation :** changez `CUSTOM_MESSAGE`, redéployez et comparez les deux entrées de l’historique.
4. **1 min — Choix et limites :** PostgreSQL local est gratuit et prévisible pour la démo. Expliquez le volume persistant, l’accès local et les secrets générés. Un service public demanderait une isolation dédiée pour exécuter le code de tiers.

## 📊 5. Matrice de Réalisation des Sprints (Méthodologie Scrum)

| Sprint | Intitulé | Fonctionnalités livrées | Statut |
| :--- | :--- | :--- | :---: |
| **Sprint 1** | Initialisation & Auth | Setup Express, JWT Token, base PostgreSQL, tables `users` & `apps` | ✅ Terminé |
| **Sprint 2** | Gestion des applications | CRUD applications, upload ZIP (`multer`), import GitHub (`simple-git`) | ✅ Terminé |
| **Sprint 3** | Docker Basics | Docker Engine API, conteneurisation isolée, mapping de ports | ✅ Terminé |
| **Sprint 4** | Automatisation Build | Détection automatique de runtime (`ProjectDetector`), génération Dockerfile | ✅ Terminé |
| **Sprint 5** | Déploiement automatique | Ports locaux dynamiques, politique de redémarrage, cycle de vie (start/stop/restart) | ✅ Terminé |
| **Sprint 6** | Monitoring & Observabilité | Logs temps réel en streaming (SSE), métriques CPU / RAM (`docker stats`), historique | ✅ Terminé |
| **Sprint 7** | Interface Utilisateur | Dashboard React, badges de technologies détectées, éditeur de variables `.env` | ✅ Terminé |
| **Sprint 8** | Stabilisation & Livrables | Scripts Windows (`start.ps1`) et Linux (`start.sh`), échantillons de démo, documentation | ✅ Terminé |
# Logs et monitoring

Après un upload ZIP ou Git, ouvrez **Historique des déploiements → Diagnostics et logs de déploiement**. Le diagnostic signale notamment le JSON invalide, les erreurs de syntaxe sur les points d’entrée Node.js détectés et les variables Compose manquantes. Corrigez les sources puis relancez le déploiement. Les logs de démarrage des services Compose sont regroupés dans **Logs en direct**. Les vues gardent une fenêtre des derniers messages ; elles ne sont pas une archive illimitée.

Les scripts `start.ps1` et `start.sh` démarrent Grafana et Prometheus. Après un déploiement réussi, le lien **Ouvrir le tableau de bord Grafana** dans la fiche de l’application affiche le CPU et la mémoire de ses conteneurs. Le [tableau de bord général](http://localhost:3001/d/paas-prod-overview) reste disponible. [Prometheus Targets](http://localhost:9090/targets) doit indiquer `paas-backend-api` **UP**. La cible interroge l’API locale à `host.docker.internal:3000`. Si elle est inaccessible depuis Docker sur Linux, démarrez l’API avec `API_BIND_HOST=0.0.0.0` sur un réseau de démonstration privé ou limitez le port avec le pare-feu. Gardez le moteur Docker en accès privé et ne lui soumettez que des projets de confiance.
