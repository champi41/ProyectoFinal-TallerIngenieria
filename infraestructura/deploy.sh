#!/bin/bash
set -e

export TF_VAR_region="us-east-1"
export TF_VAR_project="agendapro"
export TF_VAR_environment="dev"

ACCION=${1:-apply}

echo "================================================="
echo "  AgendaPro — Deploy Script (S3 + CloudFront + Fargate)"
echo "  Acción: $ACCION"
echo "================================================="

# 1. Inicializar Terraform
echo ">>> terraform init"
terraform init
terraform fmt
terraform validate

if [ "$ACCION" == "destroy" ]; then
  echo ">>> terraform destroy"
  terraform destroy -auto-approve
  exit 0
fi

# 2. Levantar la base de infraestructura para ECR y S3 primero
echo ">>> Creando recursos base en AWS..."
terraform apply -target=aws_ecr_repository.backend -target=aws_s3_bucket.frontend -auto-approve

# Obtener IDs
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query "Account" --output text)
ECR_BACKEND_URL="${AWS_ACCOUNT_ID}.dkr.ecr.${TF_VAR_region}.amazonaws.com/${TF_VAR_project}-backend"
S3_FRONTEND_BUCKET=$(terraform output -raw frontend_s3_bucket)

# 3. Compilar y subir frontend a S3
echo ">>> Compilando e instalando Frontend localmente..."
cd ../frontend
npm install
npm run build

echo ">>> Subiendo archivos estáticos a S3: $S3_FRONTEND_BUCKET"
aws s3 sync dist/ "s3://${S3_FRONTEND_BUCKET}/" --delete
cd ../infraestructura

# 4. Compilar y subir Backend a ECR
echo ">>> Autenticando Docker con ECR..."
aws ecr get-login-password --region "${TF_VAR_region}" | docker login --username AWS --password-stdin "${AWS_ACCOUNT_ID}.dkr.ecr.${TF_VAR_region}.amazonaws.com"

echo ">>> Compilando e inyectando contenedor de Backend..."
docker build -t "${TF_VAR_project}-backend" ../backend
docker tag "${TF_VAR_project}-backend:latest" "${ECR_BACKEND_URL}:latest"
docker push "${ECR_BACKEND_URL}:latest"

# 5. Aplicar todo el resto de Terraform
echo ">>> Aplicando configuración final (ECS, CloudFront, etc)..."
terraform apply -auto-approve

# 6. Invalidar caché de CloudFront para actualización instantánea
DIST_ID=$(aws cloudfront list-distributions --query "DistributionList.Items[?Origins.Items[?Id=='S3-Frontend']].Id" --output text)
if [ -n "$DIST_ID" ] && [ "$DIST_ID" != "None" ]; then
  echo ">>> Limpiando caché de CloudFront ($DIST_ID)..."
  aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" > /dev/null
fi

echo "================================================="
echo "  Despliegue completado con exito"
echo "================================================="
terraform output