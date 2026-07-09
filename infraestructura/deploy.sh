#!/bin/bash

# deploy.sh — Ciclo completo de Terraform para AgendaPro
# Uso: ./deploy.sh [apply|destroy]

set -e

export TF_VAR_region="us-east-1"
export TF_VAR_project="agendapro"
export TF_VAR_environment="dev"

ACCION=${1:-apply}

echo "========================================"
echo "  AgendaPro — Deploy Script"
echo "  Accion: $ACCION"
echo "========================================"

echo ">>> terraform init"
terraform init

echo ">>> terraform fmt"
terraform fmt

echo ">>> terraform validate"
terraform validate

if [ "$ACCION" == "destroy" ]; then
  echo ">>> terraform destroy"
  terraform destroy -auto-approve
  echo "Infraestructura destruida exitosamente."
else
  echo ">>> terraform plan"
  terraform plan

  echo ">>> terraform apply"
  terraform apply -auto-approve

  echo "Infraestructura desplegada exitosamente."
  echo ""
  echo ">>> Outputs:"
  terraform output
fi
