# NexusDeploy - Modern PaaS with Real-Time Observability & Advanced DevOps

> Automated deployment platform for full-stack web applications with intelligent project detection and Docker orchestration.

## 🚀 Démarrage local sans AWS

**Prérequis :** Node.js 22.12+ (22 LTS recommandé) et Docker avec Compose v2. Démarrez Docker Desktop sous Windows. Pour une soutenance hors connexion, lancez la plateforme et déployez les exemples une première fois pour télécharger les dépendances et mettre les images en cache.

### Windows (PowerShell)
```powershell
.\start.ps1
```

Si la stratégie PowerShell empêche de lancer le script, exécutez-le dans un processus dédié : `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start.ps1`.

### Linux / macOS (Bash)
```bash
bash start.sh
```

Ouvrez **http://localhost:5173** et créez votre propre compte. Vérifiez l’API et la connexion PostgreSQL sur **http://127.0.0.1:3000/health**. Le script attend PostgreSQL, crée `backend/.env` avec des secrets aléatoires au premier démarrage et prépare les trois archives dans `samples/`. Le backend initialise le schéma automatiquement ; aucune migration manuelle n’est nécessaire pour une base neuve.

PostgreSQL est accessible uniquement sur `127.0.0.1:54329`. Le volume Docker conserve les données après l’arrêt ou la recréation du conteneur. `docker compose stop db` arrête la base ; ne faites pas `docker compose down -v` si vous souhaitez conserver les données.

### Ancienne configuration AWS

Si `backend/.env` contient les anciennes informations AWS, déplacez-le hors du projet vers un emplacement privé, puis relancez le script pour recréer une configuration locale. Cela démarre une base neuve et ne transfère aucune donnée AWS. Révoquez les accès compromis (identifiants PostgreSQL et clés AWS concernées), remplacez les secrets applicatifs qui auraient pu être exposés et restaurez uniquement une sauvegarde vérifiée dans une base isolée. Pour la démo, utilisez des données fictives.

### Option hébergée : PostgreSQL compatible via `DATABASE_URL`

Le mode local est celui testé pour la soutenance. Si vous avez besoin d’une base partagée, créez une base PostgreSQL vierge chez un fournisseur disposant d’une offre gratuite (par exemple [Neon](https://neon.com/pricing), selon l’offre en vigueur). Renseignez sa chaîne de connexion dans `backend/.env` avec SSL et vérification du certificat (`sslmode=verify-full`), en gardant un `JWT_SECRET` aléatoire. Utilisez une connexion directe avec un rôle dédié au schéma de NexusDeploy. Le script saute alors le conteneur PostgreSQL ; Docker reste requis pour déployer les applications. Cette option héberge la base, pas le frontend ni le moteur Docker.

NexusDeploy exécute les sources soumises avec Docker : utilisez cette installation locale avec des sources de confiance uniquement. Une offre publique multi-utilisateur nécessiterait un environnement isolé pour les builds et exécutions, indépendant de la machine et de la base de la plateforme.

## 📚 Documentation

- **[CLOUD_GUIDE.md](./CLOUD_GUIDE.md)** — Vercel + Railway + PostgreSQL et pipeline GitHub Actions.
- **[DEMO_GUIDE.md](./DEMO_GUIDE.md)** - Guide complet de démonstration et soutenance (Scrum & Sprints)
- **[JENKINS_GUIDE.md](./JENKINS_GUIDE.md)** - Pipeline CI/CD Jenkins (Jenkinsfile & Docker Compose)

## ✨ Features

### Core Capabilities
- ✅ Intelligent project detection (frontend/backend/database)
- ✅ One-click ZIP file deployment
- ✅ GitHub repository deployment
- ✅ Automatic Docker Compose generation
- ✅ Multi-tech-stack support
- ✅ Production-ready build optimization
- ✅ Real-time build logging
- ✅ Health check monitoring

### Supported Stacks

#### Frontend
- React, Vue.js, Next.js, Gatsby, Svelte
- Static HTML/CSS/JS

#### Backend
- Express.js, Fastify, Koa, NestJS (Node.js)
- Flask, Django, FastAPI (Python)

#### Databases
- PostgreSQL (default)
- MySQL, MongoDB
- Redis, Elasticsearch (services)

### Vercel-Like Features
- Automatic framework detection
- Built-in health checks
- Multi-stage Docker builds
- Per-application environment variables
- Comprehensive build artifacts
- Deployment history tracking

## 🛠️ Démarrage manuel et validation

```bash
# Préparation seule (Windows : .\start.ps1 -PrepareOnly)
bash start.sh --prepare-only
# Dans deux terminaux séparés, depuis la racine :
npm --prefix backend start
npm --prefix frontend run dev
# Vérifications :
npm --prefix backend test
npm --prefix frontend run build
node scripts/smoke-demo.cjs
```

## 🔌 API Endpoints

### Deployment
```bash
# Upload ZIP file
POST /api/apps/:id/upload
Content-Type: multipart/form-data

# Deploy from GitHub
POST /api/apps/:id/git
Content-Type: application/json
{
  "repoUrl": "https://github.com/user/repo.git",
  "branch": "main"
}

# Get deployment details
GET /api/apps/:id/deployment/:deploymentId

# Get project structure
GET /api/apps/:id/structure

# Get deployment history
GET /api/deployments/:id/history
```

### Authentication
```bash
POST /api/auth/register
POST /api/auth/login
```

### Application Management
```bash
GET  /api/apps
POST /api/apps
DELETE /api/apps/:id
```

### Monitoring
```bash
GET /api/monitor/:id/logs
GET /api/monitor/:id/stats
```

## 📦 Project Structure Recognition

Sarra automatically detects and deploys:

```
my-app/
├── client/              → Frontend (React, Vue, Next.js, etc.)
├── server/              → Backend (Express, Flask, etc.)
├── .env.example         → Environment template (auto-filled)
└── docker-compose.yml   → Generated automatically
```

Or monorepo patterns:
```
monorepo/
├── apps/web/           → Frontend
├── apps/api/           → Backend
├── packages/           → Shared code
└── docker-compose.yml  → Auto-generated
```

## 🏗️ Generated Configuration

### Multi-Stage Dockerfile
```dockerfile
# Optimized builds with ~70% size reduction
# Health checks included
# Production-ready configurations
# Security headers for frontends
```

### Docker Compose with Services
```yaml
# Full service orchestration
# Automatic networking
# Database setup (PostgreSQL/MySQL/MongoDB)
# Environment variable injection
# Health check monitoring
# Restart policies
```

### Environment Configuration
```bash
# Auto-generated .env
# Secure secret generation
# Database connection strings
# API configuration
# Feature flags
```

## 📊 Tech Stack

| Component | Technology |
|-----------|------------|
| Frontend | React.js + Vite |
| Backend | Node.js + Express |
| Database | PostgreSQL |
| Containerization | Docker + Docker Compose |
| Build System | Advanced DevOps Pipeline |

## 🔄 Deployment Workflow

### From ZIP File
1. Upload ZIP archive
2. Automatic structure detection
3. Generate Dockerfiles
4. Create docker-compose.yml
5. Build Docker images
6. Deploy services
7. Access via URL

### From GitHub
1. Provide repository URL
2. Select branch (main by default)
3. Shallow clone (--depth=1)
4. Auto-detect structure
5. Generate configuration
6. Build and deploy
7. Get public URL

## 📋 Environment Variables

Platform automatically generates:
- JWT secrets
- Database credentials
- Session secrets
- API configuration
- Feature flags
- Service URLs

Customize via `.env.example` in your repository.

## 🚨 Health Checks

Automatic health endpoints:
```
Frontend: GET http://localhost:3000/
Backend: GET http://localhost:5000/health
Database: PostgreSQL health check
```

## 📈 Monitoring

- Le tableau de bord affiche les logs et les métriques des conteneurs sans Grafana. Prometheus, Alertmanager et Grafana sont des services Compose optionnels, non démarrés par le script de démo ; le collecteur doit pouvoir joindre l’API depuis Docker pour récupérer `/metrics`.
- **real-time logs** - Container output streamed to the dashboard
- **build metrics** - Build time, image size
- **service health** - Health check status
- **deployment history** - Track all deployments
- **error tracking** - Failed build diagnostics

## 🔐 Security

- JWT-based authentication
- Secure secret generation
- CORS configuration and loopback access by default
- Randomly generated local JWT and PostgreSQL secrets
- Ownership checks for deployment history, logs, and metrics

## 🚀 Exemple d’appel API local

```bash
# Verify Docker
docker --version
docker compose version

# Deploy your app
curl -X POST 'http://localhost:3000/api/apps/1/git' \
  -H 'Authorization: Bearer <token>' \
  -H 'Content-Type: application/json' \
  -d '{
    "repoUrl": "https://github.com/your/repo.git"
  }'
```

## 🐛 Troubleshooting

### Services Won't Start
```bash
# Check Docker Compose config
docker-compose config

# View logs
docker logs <container>

# Check health
docker-compose ps
```

### Build Fails
```bash
# Get deployment logs
curl http://localhost:3000/api/apps/:id/deployment/:deploymentId \
  -H 'Authorization: Bearer <token>'

# Common causes:
# - Missing package.json
# - Failed npm install  
# - Docker build error
```

### Database Connection Issues
```bash
# Verify database is running
curl -fsS http://127.0.0.1:3000/health
docker compose ps db
docker compose logs --tail 30 db
```

## 🎯 Next Steps

1. **Vérifiez `/health`** avant le premier déploiement
2. **Deploy first app** - Test ZIP or GitHub deployment
3. **Monitor build logs** - Check deployment details
4. **Access application** - Use assigned URL
5. **Review structure** - See detected tech stack
6. **Plan CI/CD** - Webhook integration (coming soon)

## 🔗 Related Projects

- [Docker Documentation](https://docs.docker.com/)
- [Docker Compose Reference](https://docs.docker.com/compose/compose-file/)
- [Vercel Deployment](https://vercel.com/)

## 📄 License

ISC

## 🤝 Contributing

Contributions welcome! See [DEMO_GUIDE.md](./DEMO_GUIDE.md) for architecture details.

## 📧 Support

For issues and questions, check the troubleshooting section or review deployment logs.

---

**Version**: 2.0.0 (DevOps Enhanced)
**Platform**: Sarra PaaS
**Last Updated**: 2026-05-06
