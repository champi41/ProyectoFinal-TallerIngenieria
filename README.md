# AgendaPro — Infraestructura como Código (IaC)

Sistema de reservas en línea para profesionales independientes (abogados, psicólogos, nutricionistas, etc.) desplegado en AWS con Terraform.

## Arquitectura

```
Internet
   │
   ▼
Internet Gateway
   │
   ▼
VPC (10.0.0.0/16)
   └── Subred Pública (10.0.1.0/24)
      ├── EC2 t3.micro — Servidor Node.js (app web)
      └── Security Group — puertos 80 y 22 restringido por CIDR
S3 Bucket — Assets estáticos
```

## Requisitos previos

- [Terraform] >= 1.3.0
- AWS CLI configurado (`aws configure`)
- Credenciales AWS con permisos de EC2, VPC y S3

## Archivos

| Archivo        | Descripción                                      |
| -------------- | ------------------------------------------------ |
| `provider.tf`  | Configura el provider AWS y versiones requeridas |
| `variables.tf` | Variables parametrizadas del proyecto            |
| `main.tf`      | Recursos: VPC, subred, SG, EC2, S3               |
| `outputs.tf`   | Valores útiles tras el apply (IP, URL, ARNs)     |
| `deploy.sh`    | Script que automatiza el ciclo completo          |

## Uso

### Desplegar infraestructura

```bash
cd infraestructura
chmod +x deploy.sh
./deploy.sh apply
```

O manualmente:

```bash
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
```

### Destruir infraestructura (limpieza)

```bash
./deploy.sh destroy
```

O manualmente:

```bash
terraform destroy
```

## Variables configurables

| Variable           | Default      | Descripción                 |
| ------------------ | ------------ | --------------------------- |
| `region`           | `us-east-1`  | Región AWS                  |
| `project`          | `agendapro`  | Prefijo de nombres          |
| `environment`      | `dev`        | Ambiente (dev/staging/prod) |
| `instance_type`    | `t3.micro`   | Tipo de instancia EC2       |
| `ssh_allowed_cidr` | `0.0.0.0/32` | CIDR autorizado para SSH    |

## Outputs

Tras el `apply`, Terraform muestra:

- `ec2_public_ip` — IP pública del servidor
- `ec2_public_dns` — DNS público de la instancia
- `web_url` — URL para acceder a la aplicación
- `s3_bucket_name` — Nombre del bucket de assets
- `sns_topic_arn` — ARN del topic SNS de alertas

## Notas importantes

- El archivo `.tfstate` está excluido del repositorio (ver `.gitignore`)
- El lockfile de Terraform se recomienda versionarlo para reproducibilidad
- Las credenciales AWS se configuran vía `aws configure`, nunca en el código
- El acceso SSH queda cerrado por defecto; ajusta `ssh_allowed_cidr` si necesitas conectarte
- Ejecutar `terraform destroy` al finalizar para evitar costos
