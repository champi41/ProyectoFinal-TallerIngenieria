#!/bin/bash
exec > /var/log/agendapro-init.log 2>&1

echo "=== Iniciando aprovisionamiento AgendaPro ==="

# 1. Descargar e Instalar Node.js 20 Oficial
echo "Instalando Node.js v20..."
cd /usr/local
curl -sL -O https://nodejs.org/dist/v20.19.0/node-v20.19.0-linux-x64.tar.xz
tar --strip-components 1 -xJf node-v20.19.0-linux-x64.tar.xz
rm -f node-v20.19.0-linux-x64.tar.xz

# 2. PM2 Global
npm install -g pm2

# 2.1 Session Manager Agent
echo "Instalando y activando SSM Agent..."
yum install -y amazon-ssm-agent || dnf install -y amazon-ssm-agent
systemctl enable amazon-ssm-agent
systemctl start amazon-ssm-agent

# 3. Preparar directorio y desplegar código real
mkdir -p /opt/agendapro
cd /opt/agendapro

echo "Extrayendo el código de la aplicación enviado desde Terraform..."
# Reconstruye el archivo ZIP que enviamos codificado desde la máquina local
echo "${app_base64}" | base64 -d > app.zip
yum install -y unzip
unzip -o app.zip
rm -f app.zip

# 4. Variables globales en el entorno
echo "AWS_REGION=${aws_region}" >> /etc/environment
echo "DYNAMODB_TABLE=${dynamodb_table}" >> /etc/environment

# 5. Instalar dependencias del proyecto real y arrancar
echo "Instalando dependencias de npm del proyecto..."
npm install

echo "Iniciando backend con PM2 como ROOT para habilitar puerto 80..."
cd /opt/agendapro
#sudo aquí para el puerto 80
AWS_REGION=${aws_region} DYNAMODB_TABLE=${dynamodb_table} sudo pm2 start server.js --name agendapro

echo "Configurando persistencia..."
sudo pm2 startup systemd -u root --hp /root --force
sudo pm2 save

echo "=== Despliegue completado exitosamente ==="