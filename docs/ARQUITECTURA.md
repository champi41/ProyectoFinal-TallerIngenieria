# AgendaPro - Documento de Infraestructura y Arquitectura

---

## 1. ARQUITECTURA GENERAL

### 1.1 Diagrama ASCII - Visión General

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              USUARIOS                                            │
│  ┌──────────────┐          ┌──────────────────┐                                 │
│  │   Cliente    │          │   Profesional    │                                 │
│  │  (Público)   │          │  (Privado)       │                                 │
│  └──────┬───────┘          └────────┬─────────┘                                 │
└─────────│──────────────────────────│─────────────────────────────────────────────┘
          │                          │
          ▼                          ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        AMAZON CLOUDFRONT (CDN)                                   │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │  Default Cache Behavior (/*): Origin = S3 Frontend Bucket                   │  │
│  │  Ordered Cache Behavior (/api/*): Origin = ALB Backend                       │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────┬───────────────────────────────────────────┘
          │                           │
          ▼                           ▼
┌──────────────────────────┐  ┌─────────────────────────────────────────────────┐
│  S3 FRONTEND BUCKET      │  │        APPLICATION LOAD BALANCER (ALB)          │
│  (Static React App)      │  │  ┌────────────────────────────────────────────┐ │
│                          │  │  │  ECS Fargate Service (Backend Node.js)     │ │
│  index.html + assets     │  │  │  - Task Definition: 256 CPU / 512 MB       │ │
│  Served via CloudFront   │  │  │  - Port 3000                               │ │
└──────────────────────────┘  │  │  - IAM Task Role (DynamoDB + S3)           │ │
                              │  │  - Health Check: /health                   │ │
                              │  └────────────────────────────────────────────┘ │
└─────────────────────────────┴─────────────────────────────────────────────────┘
                                             │
                                             ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        VPC (Multi-AZ)                                            │
│  ┌────────────────────────────────────────────────────────────────────────────┐ │
│  │ Public Subnet 1 (us-east-1a) ──► ALB + ECS Tasks                          │ │
│  │ Public Subnet 2 (us-east-1b) ──► ALB + ECS Tasks                          │ │
│  │                                                                           │ │
│  │  ┌──────────────────┐   ┌──────────────────┐   ┌─────────────────────┐   │ │
│  │  │  DynamoDB Table  │   │    S3 Bucket     │   │  CloudWatch Logs    │   │ │
│  │  │  agendapro-      │   │  agendapro-      │   │  /ecs/agendapro     │   │ │
│  │  │  reservas        │   │  assets-dev      │   │                     │   │ │
│  │  │                  │   │                  │   │                     │   │ │
│  │  │ PK: id (fecha#hora)│  │  Imágenes prof.  │   │                     │   │ │
│  │  │ Streams: ON     │   │  (Private)       │   │                     │   │ │
│  │  └──────────────────┘   └──────────────────┘   └─────────────────────┘   │ │
│  └────────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────┘
                                             │
                                             ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        LAMBDA + SNS (Notificaciones)                             │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │ DynamoDB Streams ──► Lambda (Node.js 20) ──► SNS Topic ──► Email          │  │
│  │ Trigger: INSERT/MODIFY │ Env: SNS_TOPIC_ARN  │ Protocol: email            │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

### 1.2 Flujo de una Reserva - Punta a Punta

```mermaid
sequenceDiagram
    participant C as Cliente (Navegador)
    participant CF as CloudFront
    participant S3 as S3 Frontend
    participant ALB as ALB
    participant ECS as ECS Fargate (Backend)
    participant DDB as DynamoDB
    participant Lambda as Lambda
    participant SNS as SNS
    participant Email as Email

    C->>CF: GET / (Cliente)
    CF->>S3: Request index.html + assets
    S3-->>CF: HTML + JS + CSS
    CF-->>C: HTML + JS + CSS
    
    C->>CF: GET /api/services (Carga servicios)
    CF->>ALB: /api/services
    ALB->>ECS: /api/services
    ECS->>DDB: Scan (SERVICE#*)
    DDB-->>ECS: Servicios
    ECS-->>ALB: JSON Servicios
    ALB-->>CF: JSON
    CF-->>C: JSON

    C->>CF: POST /api/reservations/reserve
    Note over C: {fecha, hora, servicio, clienteNombre,<br/>clienteEmail, clienteTelefono}
    CF->>ALB: POST /api/reservations/reserve
    ALB->>ECS: POST /api/reservations/reserve
    ECS->>DDB: getServiceDuration(servicio)
    ECS->>DDB: getWeeklySchedules()
    ECS->>DDB: Scan (fecha + estados)
    ECS->>DDB: TransactWriteCommand (Reservar N bloques)
    DDB-->>ECS: Transacción OK
    ECS-->>ALB: 201 + Slot reservado
    ALB-->>CF: 201
    CF-->>C: 201 + Slot

    Note over DDB: Stream INSERT
    DDB->>Lambda: Trigger INSERT
    Lambda->>SNS: Publish(message)
    SNS->>Email: Email al admin
```

---

## 2. STACK TECNOLÓGICO

### 2.1 Frontend: React + Vite + Nginx (Docker)

| Herramienta | Qué es | Uso en AgendaPro | Por qué se eligió |
|------------|--------|------------------|-------------------|
| **React 18** | Librería UI declarativa | SPA del cliente + panel profesional | Ecosistema maduro, hooks, rendimiento |
| **Vite 7** | Bundler ultrarrápido | Dev server + build producción | HMR instantáneo, build < 1s, ESBuild |
| **React Router 6** | Routing SPA | `/` (cliente), `/admin` (login), `/dashboard` (pro) | API moderna, lazy loading, anidación |
| **Axios** | Cliente HTTP | Llamadas a `/api/*` con interceptores JWT | Interceptors, cancelación, tipos TS |
| **CSS Puro** | Estilos nativos | Diseño system custom, dark mode | Sin dependencias, bundle < 10KB gzip |
| **Nginx (Docker)** | Web server ligero | Sirve build estático + proxy `/api` | 2MB imagen, gzip, cache headers, SPA fallback |

**Dockerfile Frontend (Multi-stage):**
```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

**nginx.conf (Proxy API + SPA Fallback):**
```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass http://backend:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;  # SPA fallback
    }
}
```

---

### 2.2 Backend: Node.js + Express (Docker)

| Herramienta | Qué es | Uso en AgendaPro | Por qué se eligió |
|------------|--------|------------------|-------------------|
| **Node.js 20** | Runtime JS server-side | API REST backend | Un solo lenguaje full-stack, npm ecosystem |
| **Express 4** | Framework web minimalista | Routing, middleware, JSON | Mínimo overhead, middleware ecosystem |
| **AWS SDK v3** | Cliente AWS modular | DynamoDB, S3, SNS | Modular (tree-shaking), TypeScript nativo |
| **jsonwebtoken** | JWT implementation | Auth panel profesional | Estándar RFC 7519, stateless |
| **Multer** | Multipart form-data | Subida imágenes a S3 | Streaming, límites tamaño, memory/storage |
| **CORS** | Middleware CORS | Permitir origen frontend | Configuración simple, preflight automático |
| **Dotenv** | Carga .env | Config por ambiente | 12-factor app, secrets fuera del código |

**Estructura por capas (Clean Architecture simplificada):**
```
src/
├── app.js                 # Express setup, middleware, routes
├── server.js              # Entry point
├── config/
│   ├── aws.js            # DynamoDB + S3 clients
│   └── env.js            # Validación env vars
├── config/
│   └── env.js
├── controllers/          # HTTP handlers (thin)
│   ├── authController.js
│   ├── reservationController.js
│   ├── availabilityController.js
│   ├── serviceController.js
│   └── uploadController.js
├── routes/               # Routing
├── services/             # Business logic (fat)
│   ├── reservationService.js  # Core: slots, reservas, transacciones
│   ├── serviceService.js      # CRUD servicios + horarios
│   ├── authService.js         # JWT login
│   └── uploadService.js       # Presigned URLs S3
├── middleware/
│   ├── authMiddleware.js      # JWT verification
│   └── errorHandler.js        # Centralized errors
└── utils/
    └── httpError.js           # Clase error con statusCode
```

---

### 2.3 Base de Datos: DynamoDB

| Característica | Detalle | Justificación |
|---------------|---------|---------------|
| **Modelo** | Single Table Design | Una tabla `agendapro-reservas`, PK = `id` (fecha#hora) |
| **PK Design** | `fecha#hora` (ej: `2026-07-20#14:30`) | Query por fecha = range query eficiente |
| **Items** | 3 tipos: `SERVICE#uuid`, `SCHEDULE#0-6`, `fecha#hora` | Single table, GSI innecesario |
| **Streams** | NEW_IMAGE | Trigger Lambda notificaciones |
| **Billing** | On-Demand (PAY_PER_REQUEST) | Cero administración, escala a cero |
| **TTL** | No usado | Reservas históricas se conservan |

**Esquema de Item (Reserva/Slot):**
```javascript
{
  id: "2026-07-20#14:30",      // PK
  fecha: "2026-07-20",
  hora: "14:30",
  clienteNombre: "Juan Pérez",
  clienteEmail: "juan@email.com",
  clienteTelefono: "+56912345678",
  servicio: "Consulta Legal",
  estado: "reservado",          // disponible | reservado | cancelada
  duracion: 60,               // minutos
  bloques: 1,                 // N bloques de 60 min
  createdAt: "2026-07-16T20:00:00.000Z",
  updatedAt: "2026-07-16T20:00:00.000Z"
}
```

**Índices de Acceso:**
| Patrón | Query/Scan | Uso |
|--------|------------|-----|
| `listAvailableSlots(fecha, servicio)` | Scan + Filter | Disponibilidad cliente |
| `listAgenda()` | Scan + Filter | Panel profesional |
| `reserveSlot(fecha, hora)` | GetItem + TransactWrite | Reserva atómica |
| `cancelReservation(id)` | DeleteItem | Cancelación |

> **Por qué no RDS/PostgreSQL:** 
> - Costo: $0/mes vs ~$15/mes (db.t3.micro)
> - Escalado: Automático vs vertical/manual
> - Operaciones: 0 admin vs backups/vacuum/indices
> - Latencia: Single-digit ms vs ~2ms (red)
> - Escala: 40K req/s vs conexiones limitadas

---

### 2.4 Contenedores: Docker + ECR

| Componente | Imagen Base | Tamaño | Multi-stage |
|-----------|-------------|--------|-------------|
| **Backend** | `node:20-alpine` | ~45 MB | Sí (build + prod) |
| **Frontend** | `node:20-alpine` (build) → `nginx:1.27-alpine` | ~22 MB | Sí (build + nginx) |

**ECR Lifecycle Policy:**
```json
{
  "rules": [{
    "rulePriority": 1,
    "description": "Mantener últimas 10 imágenes",
    "selection": {
      "tagStatus": "any",
      "countType": "imageCountMoreThan",
      "countNumber": 10
    },
    "action": { "type": "expire" }
  }]
}
```

**ECR Scan on Push:** Habilitado (`scan_on_push = true`)

---

### 2.5 Orquestación: ECS Fargate

| Parámetro | Valor | Justificación |
|-----------|-------|---------------|
| **Launch Type** | FARGATE | Serverless, sin gestionar EC2 |
| **CPU / Memory** | 256 CPU / 512 MB | Suficiente para Node.js ligero |
| **Network Mode** | awsvpc | ENI propia, IP propia, SG propia |
| **Desired Count** | 1 (dev) / 2+ (prod) | HA en prod |
| **Deployment** | Rolling (min 100%, max 200%) | Zero-downtime |
| **Health Check** | `/health` (30s interval, 5s timeout) | ALB + ECS dual check |
| **Log Driver** | awslogs → CloudWatch | Centralizado, retention 7 días |

**Task Definition (JSON):**
```json
{
  "family": "agendapro-backend",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "arn:aws:iam::123456789:role/agendapro-ecs-execution-role",
  "taskRoleArn": "arn:aws:iam::123456789:role/agendapro-ecs-task-role",
  "containerDefinitions": [{
    "name": "backend",
    "image": "123456789.dkr.ecr.us-east-1.amazonaws.com/agendapro-backend:latest",
    "portMappings": [{"containerPort": 3000, "protocol": "tcp"}],
    "essential": true,
    "environment": [
      {"name": "AWS_REGION", "value": "us-east-1"},
      {"name": "DYNAMODB_TABLE", "value": "agendapro-reservas"},
      {"name": "S3_BUCKET_NAME", "value": "agendapro-assets-dev"},
      {"name": "PROFESSIONAL_USERNAME", "value": "profesional"},
      {"name": "PROFESSIONAL_PASSWORD", "value": "AgendaPro2026!"},
      {"name": "JWT_SECRET", "value": "change-me-agendapro-jwt-secret"},
      {"name": "PORT", "value": "3000"}
    ],
    "logConfiguration": {
      "logDriver": "awslogs",
      "options": {
        "awslogs-group": "/ecs/agendapro",
        "awslogs-region": "us-east-1",
        "awslogs-stream-prefix": "backend"
      }
    }
  }]
}
```

---

### 2.6 Balanceador: Application Load Balancer (ALB)

| Característica | Configuración |
|--------------|---------------|
| **Tipo** | Application (Layer 7) |
| **Esquema** | Internet-facing |
| **Subnets** | 2 públicas (AZ A + AZ B) |
| **Security Group** | Puerto 80 (HTTP) + 443 (HTTPS) desde 0.0.0.0/0 |
| **Target Group** | ECS Service (IP mode, puerto 3000) |
| **Health Check** | `GET /health` → 200 OK, interval 30s, timeout 5s, healthy threshold 2 |
| **Listener 80** | Redirect → 443 (HTTPS) |
| **Listener 443** | Forward → Target Group (HTTPS terminación en ALB) |

**Regras de Ruteo (Listener 443):**
```hcl
# Default: S3 Frontend
default_cache_behavior {
  target_origin_id = "S3-Frontend"
  viewer_protocol_policy = "redirect-to-https"
}

# API: ALB Backend
ordered_cache_behavior {
  path_pattern     = "/api/*"
  target_origin_id = "ALB-Backend"
  allowed_methods  = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
}
```

---

### 2.7 Red: VPC Multi-AZ

| Recurso | Configuración |
|---------|---------------|
| **VPC CIDR** | `10.0.0.0/16` |
| **Subnet Pública 1** | `10.0.10.0/24` (us-east-1a) |
| **Subnet Pública 2** | `10.0.20.0/24` (us-east-1b) |
| **IGW** | `agendapro-igw` |
| **Route Table** | `0.0.0.0/0 → IGW` |
| **NAT Gateway** | No requerido (tareas Fargate en públicas con IP pública) |

**Security Groups:**

| SG | Ingress | Egress |
|----|---------|--------|
| **ALB SG** | 80/443 desde 0.0.0.0/0 | Todo |
| **ECS Tasks SG** | 3000 desde ALB SG | Todo (DynamoDB, S3, SNS via VPC endpoints o NAT) |

> **Nota:** No hay NAT Gateway para ahorrar costos (~$45/mes). Las tareas Fargate en subredes públicas obtienen IP pública y acceden a DynamoDB/S3/SNS via Internet Gateway. Para producción estricta, añadir NAT Gateway + subredes privadas.

---

### 2.8 Función Serverless: Lambda (Notificaciones)

```javascript
// Trigger: DynamoDB Streams (INSERT/MODIFY)
// Runtime: Node.js 20.x
// Memoria: 128 MB / Timeout: 30s

exports.handler = async (event) => {
  for (const record of event.Records) {
    if (record.eventName === "INSERT" || record.eventName === "MODIFY") {
      const newImage = record.dynamodb.NewImage;
      const estado = newImage.estado?.S;
      if (estado === "reservado") {
        const mensaje = `¡Nueva Reserva!\nID: ${newImage.id.S}\nCliente: ${newImage.clienteNombre.S}...`;
        await sns.send(new PublishCommand({
          TopicArn: process.env.SNS_TOPIC_ARN,
          Subject: "AgendaPro - Nueva Reserva",
          Message: mensaje
        }));
      }
    }
  }
}
```

| Config | Valor |
|--------|-------|
| **Runtime** | Node.js 20.x |
| **Memoria** | 128 MB |
| **Timeout** | 30 segundos |
| **Trigger** | DynamoDB Streams (LATEST) |
| **Batch Size** | 10 |
| **Retry** | 2 intentos (DLQ opcional) |

---

### 2.9 Almacenamiento: S3

| Bucket | Uso | Configuración |
|--------|-----|---------------|
| **Frontend** | `agendapro-frontend-web-dev` | Static website hosting + CloudFront OAC |
| **Assets** | `agendapro-assets-dev` | Imágenes profesionales (logo, perfil) |

**Política S3 Frontend (OAC):**
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "AllowCloudFrontServicePrincipal",
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::agendapro-frontend-web-dev/*",
    "Condition": {
      "StringEquals": {
        "AWS:SourceArn": "arn:aws:cloudfront::123456789:distribution/E2M86HZBZNNX56"
      }
    }
  }]
}
```

**Política S3 Assets (Privado):**
- `PublicAccessBlock`: Todo true
- Solo acceso via Presigned URL (backend) o CloudFront OAC

---

### 2.10 Seguridad: IAM + JWT

#### IAM Roles (Mínimo Privilegio)

| Role | Permisos | Uso |
|------|----------|-----|
| **ECS Execution Role** | `AmazonECSTaskExecutionRolePolicy` + `ECR:BatchGetImage` + `Logs:*` | Pull imagen ECR + logs CloudWatch |
| **ECS Task Role** | `DynamoDB: PutItem, GetItem, UpdateItem, DeleteItem, Scan, Query` en `agendapro-reservas`<br>`S3: PutObject, GetObject, ListBucket` en `agendapro-assets-dev` | Backend runtime |
| **Lambda Role** | `DynamoDB: GetRecords, GetShardIterator, DescribeStream`<br>`SNS: Publish`<br>`Logs: *` | Notificaciones |

#### JWT Authentication (Profesional)

```javascript
// authService.js - Login
function login(username, password) {
  const expectedUser = process.env.PROFESSIONAL_USERNAME; // "profesional"
  const expectedPass = process.env.PROFESSIONAL_PASSWORD; // "AgendaPro2026!"
  
  if (username !== expectedUser || password !== expectedPass) {
    throw new HttpError(401, "Credenciales inválidas");
  }
  
  const token = jwt.sign(
    { role: "professional", username },
    process.env.JWT_SECRET,          // "change-me-agendapro-jwt-secret"
    { expiresIn: "8h" }
  );
  
  return { token, professional: { username } };
}

// authMiddleware.js - Protección
function requireProfessional(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ error: "No autenticado" });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Token inválido o expirado" });
  }
}
```

**Rutas Protegidas:**
- `GET /api/reservations/agenda` - Lista agenda
- `GET /api/reservations/agenda/reserved` - Solo reservadas
- `PATCH /api/reservations/:id/cancel` - Cancelar (profesional)
- `POST /api/services/*` - CRUD servicios
- `POST /api/uploads` - Subida imagen

> **Nota producción:** Migrar a bcrypt + tabla usuarios + refresh tokens

---

### 4.2 IAM Role ECS (Mínimo Privilegio)

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Scan",
        "dynamodb:Query",
        "dynamodb:TransactWriteItems"
      ],
      "Resource": "arn:aws:dynamodb:us-east-1:123456789:table/agendapro-reservas"
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::agendapro-assets-dev",
        "arn:aws:s3:::agendapro-assets-dev/*"
      ]
    }
  ]
}
```

**Principio aplicado:** Cada acción tiene resource ARN específico, sin `*`

---

### 4.3 S3 Completamente Privado

```hcl
resource "aws_s3_bucket_public_access_block" "assets" {
  bucket                  = aws_s3_bucket.assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
```

**Acceso a imágenes:**
1. Profesional sube imagen → Backend genera **Presigned URL PUT** (5 min)
2. Frontend sube directo a S3 con URL firmada
3. Para visualizar: Backend genera **Presigned URL GET** (1 hora)
3. CloudFront OAC para servir frontend (no assets)

---

### 4.4 Sin SSH (SSM Session Manager)

```hcl
resource "aws_iam_role" "ec2_ssm_role" {
  name = "agendapro-ec2-ssm-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.ec2_ssm_role.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}
```

**Acceso a instancia:**
```bash
# En lugar de SSH (puerto 22 cerrado):
aws ssm start-session --target i-0123456789abcdef0 --region us-east-1
```

**Ventajas:**
- Puerto 22 cerrado en SG (superficie ataque 0)
- Auditoría completa en CloudTrail
- MFA obligatorio en consola AWS
- No keys management

---

## 5. COSTOS Y CLEANUP

### 5.1 Estimación Costos Demo (1 hora)

| Servicio | Configuración | Costo/hora (USD) |
|----------|---------------|------------------|
| **CloudFront** | 10 GB transfer + 1M req | ~$0.0085 |
| **ALB** | 1 LCU/h | ~$0.008 |
| **ECS Fargate** | 1 task (0.25 vCPU, 0.5 GB) | ~$0.014 |
| **DynamoDB** | On-Demand (10K reads, 1K writes) | ~$0.001 |
| **S3** | 1 GB storage + 10K req | ~$0.0003 |
| **Lambda** | 100 invocaciones (128MB, 100ms) | ~$0.0000002 |
| **CloudWatch Logs** | 100 MB ingest + 1 GB storage | ~$0.005 |
| **SNS** | 10 emails | ~$0.0002 |
| **ECR** | 500 MB storage | ~$0.0005 |
| **TOTAL/hora** | | **~$0.04 USD** |

**Demo 2 horas:** ~$0.08 USD

### 5.2 Qué Genera Costo vs Gratis

| Genera Costo | Free Tier / Gratis |
|--------------|-------------------|
| ALB (~$16/mes) | CloudFront 1 TB/mes |
| Fargate (~$10/mes/task) | DynamoDB 25 GB storage |
| CloudWatch Logs (>5 GB) | DynamoDB 25 WCU/RCU |
| S3 Storage (>5 GB) | Lambda 1M req / 400K GB-s |
| Data Transfer OUT | CloudWatch Metrics 10 custom |
| NAT Gateway (si se usa) | SNS 100K publishes |

> **Nota:** Sin NAT Gateway (tareas en subredes públicas) se ahorran ~$45/mes

---

### 5.3 Cleanup Completo (Terraform Destroy)

```bash
cd infraestructura

# 1. Verificar qué se va a destruir
terraform plan -destroy

# 2. Destruir todo (confirmar "yes")
terraform destroy -auto-approve

# 3. Verificar recursos huérfanos en consola AWS:
# - ECR: imágenes (lifecycle policy limpia >10)
# - CloudWatch Log Groups: retention 7 días auto-limpia
# - S3 Buckets: force_destroy = true en Terraform
# - DynamoDB: tabla se borra con destroy
# - IAM Roles/Policies: se borran con destroy
# - CloudFront: distribution se deshabilita + borra (espera ~15 min)
```

**Verificación Post-Destroy:**
```bash
# Verificar que no quedan recursos
aws ecs list-clusters --region us-east-1
aws dynamodb list-tables --region us-east-1
aws s3 ls
aws cloudfront list-distributions
aws lambda list-functions --region us-east-1
aws iam list-roles --path-prefix /agendapro/
```

---

## Resumen Técnico Clave

| Decisión | Trade-off | Resultado |
|----------|-----------|-----------|
| **DynamoDB vs RDS** | Costo/ops vs queries complejas | ✅ Simple, barato, escalable |
| **Fargate vs EC2** | Costo base vs control | ✅ Sin gestionar EC2, pay-per-use |
| **CloudFront + S3 + ALB** | Complejidad vs rendimiento | ✅ CDN global, SSL gratis, SPA ready |
| **LocalStack** | Simulación vs real | ✅ Dev gratis, CI/CD ready |
| **JWT hardcodeado** | Simplicidad vs seguridad | ⚠️ Demo OK, prod → bcrypt + DB |
| **Single Table DynamoDB** | Complejidad modelo vs performance | ✅ 1 tabla, PK compuesto, sin GSI |
| **TransactWriteItems** | Complejidad vs atomicidad | ✅ Reserva multi-bloque atómica |

---

**Documento generado para defensa de proyecto AgendaPro**  
*Arquitectura serverless, cloud-native, infraestructura como código*