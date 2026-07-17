#!/bin/bash
set -euo pipefail

TABLE_NAME="agendapro-reservas"
BUCKET_NAME="agendapro-assets-dev"
TODAY="$(date +%F)"
TOMORROW="$(date -d '+1 day' +%F)"

awslocal dynamodb create-table \
  --table-name "$TABLE_NAME" \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  >/dev/null 2>&1 || true

awslocal s3 mb "s3://$BUCKET_NAME" >/dev/null 2>&1 || true

seed_slot() {
  local date_value="$1"
  local time_value="$2"
  local service_value="$3"
  local slot_id="${date_value}#${time_value}"

  awslocal dynamodb put-item \
    --table-name "$TABLE_NAME" \
    --item '{
      "id": {"S": "'"$slot_id"'"},
      "fecha": {"S": "'"$date_value"'"},
      "hora": {"S": "'"$time_value"'"},
      "clienteNombre": {"S": ""},
      "clienteEmail": {"S": ""},
      "clienteTelefono": {"S": ""},
      "servicio": {"S": "'"$service_value"'"},
      "estado": {"S": "disponible"},
      "createdAt": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"},
      "updatedAt": {"S": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"}
    }' >/dev/null
}

seed_slot "$TODAY" "09:00" "Consulta Legal"
seed_slot "$TODAY" "10:00" "Consulta Nutricional"
seed_slot "$TODAY" "11:00" "Sesión Psicología"
seed_slot "$TOMORROW" "09:00" "Consulta Legal"
seed_slot "$TOMORROW" "10:00" "Asesoría Financiera"
