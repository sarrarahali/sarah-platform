pipeline {
    agent any

    environment {
        PROJECT_NAME = 'sarah-platform'
        BACKEND_IMAGE = 'sarah-platform-backend:latest'
        FRONTEND_IMAGE = 'sarah-platform-frontend:latest'
        NODE_ENV = 'production'
    }

    options {
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10'))
        disableConcurrentBuilds()
    }

    stages {
        stage('🔍 1. Verification de l\'environnement') {
            steps {
                echo '=== Verification des outils DevOps ==='
                sh 'node -v'
                sh 'npm -v'
                sh 'docker --version'
                sh 'git --version'
            }
        }

        stage('📦 2. Installation des dependances') {
            steps {
                echo '=== Installation des packages Backend et Frontend ==='
                dir('backend') {
                    sh 'npm ci --include=dev --no-audit --no-fund'
                }
                dir('frontend') {
                    sh 'npm ci --include=dev --no-audit --no-fund'
                }
            }
        }

        stage('🧪 3. Tests Automatiques & Validation') {
            steps {
                echo '=== Execution de la suite de tests Backend ==='
                dir('backend') {
                    sh 'npm test'
                }
            }
        }

        stage('⚡ 4. Build du Frontend React') {
            steps {
                echo '=== Compilation de l\'application React / Vite ==='
                dir('frontend') {
                    sh 'npm run build'
                }
            }
        }

        stage('🐳 5. Construction des Images Docker') {
            steps {
                echo '=== Generation des images de production Docker ==='
                dir('backend') {
                    sh 'docker build -t ${BACKEND_IMAGE} .'
                }
            }
        }

        stage('🚀 6. Smoke Test & Validation Deploiement') {
            steps {
                echo '=== Validation du conteneur en environnement isole ==='
                sh '''
                    set +x
                    suffix=$(node -p "require('crypto').randomUUID()")
                    network="nexus-smoke-$suffix"
                    database="nexus-db-$suffix"
                    api="nexus-api-$suffix"
                    cleanup() {
                        docker rm -fv "$api" "$database" >/dev/null 2>&1 || true
                        docker network rm "$network" >/dev/null 2>&1 || true
                    }
                    trap cleanup EXIT
                    export DB_PASSWORD=$(node -p "require('crypto').randomBytes(32).toString('hex')")
                    export JWT_SECRET=$(node -p "require('crypto').randomBytes(32).toString('hex')")
                    docker network create "$network"
                    docker run -d --name "$database" --network "$network" -e POSTGRES_USER=nexusdeploy -e POSTGRES_DB=nexusdeploy -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:15-alpine
                    for attempt in $(seq 1 30); do
                        if docker exec "$database" pg_isready -h 127.0.0.1 -U nexusdeploy -d nexusdeploy >/dev/null; then break; fi
                        sleep 1
                    done
                    docker run -d --name "$api" --network "$network" -e DB_HOST="$database" -e DB_PORT=5432 -e DB_PASSWORD -e JWT_SECRET -e DEPLOYMENT_MODE=cloud "$BACKEND_IMAGE"
                    for attempt in $(seq 1 30); do
                        if docker exec "$api" node -e "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"; then
                            exit 0
                        fi
                        sleep 1
                    done
                    docker logs "$api"
                    exit 1
                '''
            }
        }
    }

    post {
        success {
            echo '==============================================='
            echo '✅ Pipeline Jenkins terminee avec succes !'
            echo '   Tests, build et disponibilite de l API valides.'
            echo '==============================================='
        }
        failure {
            echo '==============================================='
            echo '❌ Echec de la pipeline Jenkins. Verifiez les logs.'
            echo '==============================================='
        }
        always {
            deleteDir()
        }
    }
}
