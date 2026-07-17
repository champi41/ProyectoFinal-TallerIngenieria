# AgendaPro

> Plataforma de agendamiento profesional **serverless, cloud-native, multi-AZ** — 100% infraestructura como código.

---

## 🎯 Contexto de Negocio

**Problema:** Profesionales independientes (abogados, psicólogos, nutricionistas, asesores) gestionan su agenda manualmente: papel, WhatsApp, planillas. Resultado: doble reservación, pérdida de clientes, carga administrativa alta.

**Solución — AgendaPro:** Plataforma SaaS de dos caras:
- **Cliente (público):** Reserva 24/7, elige servicio/fecha/hora, confirmación inmediata.
- **Profesional (privado):** Panel con login: gestiona horarios, servicios, cancelaciones, sube logo.

**Propuesta de valor:**
- **Time-to-market:** Despliegue en minutos vía IaC
- **Costo marginal ~$0:** Serverless, pay-per-use
- **Escalabilidad nativa:** 1 → 10,000 reservas/día sin cambios de infra
- **Soberanía de datos:** Datos en **tu cuenta AWS**, no en SaaS de terceros

---

## 🏗️ Arquitectura

### Diagrama Lógico (C4 Nivel 2)

```
┌─────────────┐         ┌─────────────────┐         ┌──────────────────┐
│   CLIENTE   │────────▶│   CLOUDFRONT    │────────▶│    S3 FRONTEND   │
│  (Navegador)│         │    (CDN + WAF)  │         │  React + Vite    │
└─────────────┘         └────────┬────────┘         └──────────────────┘
                                 │
                     ┌───────────┴────────────┐
                     ▼                         ▼
               ┌─────────────┐           ┌──────────────┐
               │     ALB     │──────────▶│  ECS FARGATE │
               │  (Layer 7)  │   /api/*  │  (Backend)   │
               └─────────────┘           └──────┬───────┘
                                                │
                                 ┌──────────────┼──────────────┐
                                 ▼             ▼              ▼
                          ┌────────────┐ ┌────────────┐ ┌─────────────┐
                          │  DYNAMODB  │ │     S3     │ │   LAMBDA    │
                          │ (Reservas) │ │  (Assets)  │ │ (Notifica-  │
                          │ SingleTable│ │  (Imágenes)│ │  ciones)    │
                          └────────────┘ └────────────┘ └──────┬──────┘
                                                                │
                                                        ┌───────┴───────┐
                                                        │      SNS      │
                                                        │  (Email/Email)│
                                                        └───────────────┘
```

### Flujo de Reserva (End-to-End)

```mermaid
sequenceDiagram
    participant C as Cliente
    participant CF as CloudFront
    participant S3 as S3 Frontend
    participant ALB as ALB
    participant ECS as ECS Fargate
    participant DDB as DynamoDB
    participant Lambda as Lambda
    participant SNS as SNS
    participant Email as Email

    C->>CF: GET /
    CF->>S3: index.html + assets
    S3-->>CF: HTML + JS + CSS
    CF-->>C: SPA cargada

    C->>CF: GET /api/services
    CF->>ALB: /api/services
    ALB->>ECS: /api/services
    ECS->>DDB: Scan (SERVICE#*)
    DDB-->>ECS: Servicios
    ECS-->>ALB: JSON
    ALB-->>CF: JSON
    CF-->>C: JSON

    C->>CF: POST /api/reservations/reserve
    Note over C: {fecha, hora, servicio, clienteNombre,<br/>clienteEmail, clienteTelefono}
    CF->>ALB: POST /api/reservations/reserve
    ALB->>ECS: POST /api/reservations/reserve
    ECS->>DDB: getServiceDuration()
    ECS->>DDB: getWeeklySchedules()
    ECS->>DDB: Scan (fecha + estados)
    ECS->>DDB: TransactWriteCommand (N bloques)
    DDB-->>ECS: Transacción OK
    ECS-->>ALB: 201 + Slot
    ALB-->>CF: 201
    CF-->>C: 201 + Slot

    Note over DDB: Stream INSERT
    DDB->>Lambda: Trigger INSERT
    Lambda->>SNS: Publish(message)
    SNS->>Email: Email admin
```

---

## 🛠️ Stack Tecnológico

| Capa | Tecnología | Versión | Justificación |
|------|------------|---------|---------------|
| **Frontend** | React + Vite | 18 / 7 | HMR < 100ms, bundle 230KB gzip |
| **Routing** | React Router | 6.30 | Nested routes, lazy loading |
| **HTTP Client** | Axios | 1.11 | Interceptors JWT, cancelación |
| **Backend** | Node.js + Express | 20 / 4.21 | Un solo lenguaje, ecosistema maduro |
| **Base de Datos** | **DynamoDB** | On-Demand | $0 idle, escala 40K req/s, 0 admin, streams nativos |
| **Contenedores** | Docker + ECR | 20-alpine / nginx | Multi-stage, ~22MB frontend |
| **Orquestación** | **ECS Fargate** | 256 CPU / 512 MB | Serverless, sin EC2, HA Multi-AZ |
| **CDN/Edge** | CloudFront | 2 orígenes | SSL gratis, cache edge, SPA routing |
| **Balanceador** | ALB | Layer 7 | Health checks, SSL termination |
| **Serverless** | Lambda + SNS | Node 20 | Async, $0.0000002/inv |
| **Almacenamiento** | S3 | 2 buckets | Static hosting + assets privados |
| **IaC** | Terraform | 1.0+ | 100% declarativo, state locking |
| **Dev Local** | Docker Compose + LocalStack | 3.7 | $0 dev, offline, CI/CD ready |

---

## 🏗️ Infraestructura (Terraform)

### Recursos Principales (`infraestructura/main.tf`)

| Recurso | Propósito |
|---------|-----------|
| `aws_vpc` + 2 subnets públicas (AZ A/B) | Red Multi-AZ para ALB + ECS |
| `aws_ecr_repository` | Registry privado imágenes backend |
| `aws_security_group` (ALB + ECS) | SG ALB: 80/443 0.0.0.0/0; SG ECS: 3000 desde ALB |
| `aws_iam_role` (execution + task) | Least privilege: DynamoDB + S3 solo |
| `aws_dynamodb_table` | `agendapro-reservas`, PK=`id` (fecha#hora), Streams=NEW_IMAGE |
| `aws_ecs_cluster` + `aws_ecs_task_definition` | Fargate, awsvpc, 256 CPU / 512 MB |
| `aws_ecs_service` | Desired=1, Rolling update (min 100%, max 200%) |
| `aws_lb` + `aws_lb_target_group` + `aws_lb_listener` | ALB internet-facing, health check `/health` |
| `aws_s3_bucket` (frontend + assets) | Static hosting + OAC para CloudFront |
| `aws_cloudfront_distribution` | 2 orígenes: S3 (default) + ALB (`/api/*`) |
| `aws_lambda_function` + `aws_lambda_event_source_mapping` | Node 20, 128MB, Streams → SNS |
| `aws_sns_topic` + `aws_sns_topic_subscription` | Email admin |
| `aws_sns_topic` + `aws_sns_topic_subscription` | Alertas CloudWatch |

### Variables Críticas (`infraestructura/variables.tf`)

| Variable | Descripción | Default |
|----------|-------------|---------|
| `region` | Región AWS | `us-east-1` |
| `project` | Prefijo recursos | `agendapro` |
| `environment` | Ambiente | `dev` |
| `professional_username` | Usuario panel | `profesional` |
| `professional_password` | Contraseña panel | `AgendaPro2026!` |
| `jwt_secret` | Firma JWT | **cambiar en prod** |
| `alarm_email` | Notificaciones | `benjaminignacio.tabilo@alumnos.ulagos.cl` |
| `frontend_bucket_name` | Bucket S3 único | `agendapro-frontend-web-dev` |

---

## 🔐 Seguridad

| Capa | Implementación |
|------|----------------|
| **IAM** | Task Role least-privilege: solo `dynamodb:*` en tabla + `s3:*` en bucket assets |
| **Autenticación** | JWT HS256, 8h expiry, hardcoded user/pass (demo) → **Prod: Cognito + bcrypt + Refresh Tokens** |
| **S3** | `PublicAccessBlock` todo `true`; acceso solo via Presigned URL (PUT 5min, GET 1h) o CloudFront OAC |
| **Red** | SG ALB: 80/443 0.0.0.0/0; SG ECS: 3000 solo desde SG ALB |
| **Acceso instancias** | Puerto 22 cerrado; acceso vía **SSM Session Manager** |
| **Secrets** | Sin credenciales en código/imagen; IAM Role en runtime; secrets en env vars Terraform |

---

## 💰 Costos y Optimización

### Estimación Demo (1 hora)
| Servicio | Costo/hora |
|----------|------------|
| CloudFront (10 GB + 1M req) | $0.0085 |
| ALB (1 LCU/h) | $0.008 |
| Fargate (1 task, 0.25 vCPU, 0.5 GB) | $0.014 |
| DynamoDB On-Demand (10K R / 1K W) | $0.001 |
| S3 (1 GB + 10K req) | $0.0003 |
| Lambda (100 invoc, 128MB, 100ms) | ~$0 |
| CloudWatch Logs (100 MB + 1 GB) | $0.005 |
| **TOTAL/hora** | **~$0.04 USD** |

### Optimizaciones Aplicadas
| Optimización | Ahorro |
|--------------|--------|
| **Sin NAT Gateway** (tareas en subredes públicas) | **$45/mes** |
| ECR Lifecycle Policy (keep 10) | ~$2/mes |
| DynamoDB On-Demand vs Provisioned | 90% menos en carga variable |
| CloudFront Compress + Cache TTL 0 para API | 60% menos transferencia |
| Lambda 128MB vs 512MB | 75% menos costo/invocación |
| CloudWatch Retention 7 días | 80% menos storage logs |

### Proyección 1,000 reservas/día
| Recurso | Costo Mensual |
|---------|---------------|
| CloudFront (50 GB) | ~$4.50 |
| ALB (100 LCU/h) | ~$18 |
| Fargate (2 tasks 24/7) | ~$20 |
| DynamoDB (500K R / 50K W) | ~$3.50 |
| S3 (5 GB) | $0.12 |
| **Total** | **~$46/mes** |

---

## 🚀 Desarrollo y Despliegue

### Local (Docker Compose + LocalStack)
```bash
docker compose up --build
# Frontend: http://localhost:8080
# Backend API: http://localhost:3000/api
# Credenciales pro: profesional / AgendaPro2026!
```

### Despliegue AWS
```bash
cd infraestructura
terraform init
terraform fmt && terraform validate
terraform apply -auto-approve
# URL pública en output: web_url = "https://dxxx.cloudfront.net"
```

### Deploy Manual Frontend
```bash
cd frontend && npm run build
aws s3 sync dist/ s3://agendapro-frontend-web-dev --delete
aws cloudfront create-invalidation --distribution-id E2M86HZBZNNX56 --paths "/*"
```

### Deploy Backend (Docker → ECR → ECS)
```bash
cd backend
docker build -t agendapro-backend .
docker tag agendapro-backend:latest 123456789.dkr.ecr.us-east-1.amazonaws.com/agendapro-backend:latest
docker push 123456789.dkr.ecr.us-east-1.amazonaws.com/agendapro-backend:latest
aws ecs update-service --cluster agendapro-cluster --service agendapro-backend --force-new-deployment
```

### Cleanup
```bash
cd infraestructura
terraform plan -destroy
terraform destroy -auto-approve
# Verificar: ECS, DDB, S3, CF, Lambda, IAM, ECR
```

---

## 📊 Observabilidad

| Componente | Métricas / Logs |
|------------|-----------------|
| **ECS** | CPU, Memory, Running Tasks, Deployment |
| **ALB** | RequestCount, TargetResponseTime, HTTPCode_Target_5XX |
| **DynamoDB** | ConsumedRead/WriteCapacity, ThrottledRequests |
| **Lambda** | Invocations, Duration, Errors, Throttles |
| **CloudWatch Logs** | `/ecs/agendapro` (retención 7 días) |
| **Alarmas** | CPU > 80% (5 min), 5XX > 1% (5 min), Throttles > 0 |
| **SNS** | `agendapro-alertas` → Email admin |

---

## 📁 Estructura del Proyecto

```
hito1-iac/
├── frontend/                 # React + Vite
│   ├── src/
│   │   ├── pages/            # ClientBooking, AdminLogin, ProfessionalDashboard
│   │   ├── components/       # ServiceManager, WeeklyScheduleManager
│   │   ├── services/         # api.js, reservations.js, services.js, auth.js
│   │   └── styles/index.css  # CSS puro, dark mode, responsive
│   ├── nginx.conf            # Proxy /api + SPA fallback
│   └── Dockerfile            # Multi-stage: node:20-alpine → nginx:1.27-alpine
│
├── backend/                  # Node.js + Express
│   ├── src/
│   │   ├── config/           # aws.js, env.js
│   │   ├── controllers/      # Thin handlers
│   │   ├── routes/           # REST endpoints
│   │   ├── services/         # Lógica negocio (reservationService.js core)
│   │   ├── middleware/       # authMiddleware, errorHandler
│   │   └── utils/            # httpError.js
│   └── Dockerfile            # node:20-alpine, npm ci --omit=dev
│
├── infraestructura/          # Terraform
│   ├── main.tf               # Recursos principales
│   ├── variables.tf          # Inputs con defaults
│   ├── outputs.tf            # URLs, ARNs, IDs
│   ├── provider.tf           # AWS + random
│   ├── deploy.sh             # Script despliegue automatizado
│   └── lambda_function.zip   # Código Lambda (generado)
│
├── docker-compose.yml        # LocalStack + Backend + Frontend
├── docs/
│   ├── ARQUITECTURA.md       # Detalle técnico
│   ├── INFORME_PROYECTO.md   # Este documento
│   └── infraestructura.html  # Diagrama visual standalone
│
└── .gitignore                # Ver sección abajo
```

---

## 🚫 .gitignore — Qué NO Subir

```gitignore
# Estado Terraform — NUNCA
*.tfstate
*.tfstate.backup
*.tfstate.lock.info
# .terraform.lock.hcl SÍ se versiona (lock de providers)

.terraform/

.venv/

backend/node_modules/
frontend/node_modules/
frontend/dist/

.env
.env.local
.env.*.local
backend/.env
backend/.env.local
frontend/.env
frontend/.env.local

*.tfvars
*.tfvars.json

infraestructura/app.zip
infraestructura/backend.zip
infraestructura/frontend.zip
infraestructura/lambda_function.zip
*.zip

*.pem
*.key
credentials

.DS_Store
Thumbs.db

.idea/
.vscode/
*.swp
*.swo
*~

*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*

coverage/
.nyc_output/
```

> **Nota clave:** `.terraform.lock.hcl` **SÍ se versiona** (lock de proveedores para builds reproducibles). Lo que NO se sube es el directorio `.terraform/` (plugins descargados).

---

## 📈 Roadmap

| Trimestre | Objetivo |
|-----------|----------|
| **Q3 2026** | Auth → Cognito + bcrypt + Refresh Tokens + MFA |
| **Q3 2026** | Tests: Jest + Supertest + Cypress > 80% coverage |
| **Q4 2026** | Multi-tenant real (`tenant_id` en PK) + Stripe Billing |
| **Q4 2026** | App móvil (React Native / Expo) compartiendo API |
| **2027** | Marketplace profesionales + Reviews + Calendar Sync (Google/Outlook) |

---

## 📝 Conclusiones

1. **Serverless-first** elimina ops: $0 idle, escala automática, 0 patching.
2. **Single Table Design** en DynamoDB elimina joins y GSI; 1 tabla, PK compuesto, acceso O(1).
3. **TransactWriteItems** es crítico para reservas multi-bloque atómicas (evita overbooking).
4. **CloudFront + S3 + ALB** = 1 dominio, SSL gratis, SPA routing, API enrutada, cache edge.
5. **LocalStack + Docker Compose** = dev 10x más rápido, $0, offline, CI-ready.
6. **Terraform 100%** = infra reproducible, auditable, destruible en 1 comando.
6. **Próximo salto:** Auth real (Cognito), multi-tenant, billing (Stripe), app móvil.

---

**AgendaPro** — *Arquitectura serverless, cloud-native, infraestructura como código*  
*Documento versionado en `docs/INFORME_PROYECTO.md` — Última actualización: Julio 2026*