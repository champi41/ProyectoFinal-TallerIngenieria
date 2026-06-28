#!/bin/bash

# deploy.sh — Ciclo completo de Terraform para AgendaPro
# Uso: ./deploy.sh [apply|destroy]

set -e

# Variables de entorno para Terraform
export TF_VAR_region="us-east-1"
export TF_VAR_project="agendapro"
export TF_VAR_environment="dev"

ACCION=${1:-apply}

echo "========================================"
echo "  AgendaPro — IaC Deploy Script"
echo "  Acción: $ACCION"
echo "========================================"

# Paso 1: Inicializar
echo ""
echo ">>> terraform init"
terraform init

# Paso 2: Formatear
echo ""
echo ">>> terraform fmt"
terraform fmt

# Paso 3: Validar
echo ""
echo ">>> terraform validate"
terraform validate

if [ "$ACCION" == "destroy" ]; then
  # Destruir infraestructura
  echo ""
  echo ">>> terraform destroy"
  terraform destroy -auto-approve
  echo ""
  echo "✓ Infraestructura destruida exitosamente."

else
  # Paso 4: Plan
  echo ""
  echo ">>> terraform plan"
  terraform plan

  # Paso 5: Apply
  echo ""
  echo ">>> terraform apply"
  terraform apply -auto-approve

  echo ""
  echo "✓ Infraestructura desplegada exitosamente."
  echo ""
  echo ">>> Outputs:"
  terraform output
fi
