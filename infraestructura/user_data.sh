#!/bin/bash
set -euo pipefail

exec > /var/log/agendapro-init.log 2>&1

echo "=== Iniciando aprovisionamiento AgendaPro ==="

echo "Instalando paquetes base..."
dnf install -y unzip nginx

echo "Instalando Node.js v20..."
cd /usr/local
curl -sL -O https://nodejs.org/dist/v20.19.0/node-v20.19.0-linux-x64.tar.xz
tar --strip-components 1 -xJf node-v20.19.0-linux-x64.tar.xz
rm -f node-v20.19.0-linux-x64.tar.xz

echo "Instalando PM2 globalmente..."
npm install -g pm2

echo "Instalando y activando SSM Agent..."
dnf install -y amazon-ssm-agent || yum install -y amazon-ssm-agent
systemctl enable amazon-ssm-agent
systemctl start amazon-ssm-agent

echo "Preparando directorios de despliegue..."
mkdir -p /opt/agendapro/backend
mkdir -p /opt/agendapro/frontend
mkdir -p /var/www/agendapro/frontend

echo "Descomprimiendo backend y frontend..."
echo "${backend_base64}" | base64 -d > /tmp/backend.zip
echo "${frontend_base64}" | base64 -d > /tmp/frontend.zip
unzip -o /tmp/backend.zip -d /opt/agendapro/backend
unzip -o /tmp/frontend.zip -d /opt/agendapro/frontend
rm -f /tmp/backend.zip /tmp/frontend.zip

echo "Creando variables de entorno del backend..."
cat > /opt/agendapro/backend/.env <<EOF
AWS_REGION=${aws_region}
DYNAMODB_TABLE=${dynamodb_table}
S3_BUCKET_NAME=${s3_bucket_name}
PROFESSIONAL_USERNAME=${professional_username}
PROFESSIONAL_PASSWORD=${professional_password}
JWT_SECRET=${jwt_secret}
PORT=3000
EOF

echo "Instalando dependencias del backend..."
cd /opt/agendapro/backend
npm install

echo "Instalando dependencias del frontend..."
cd /opt/agendapro/frontend
npm install

echo "Construyendo frontend React..."
npm run build

echo "Publicando build estático detrás de Nginx..."
rm -rf /var/www/agendapro/frontend/*
cp -R /opt/agendapro/frontend/dist/* /var/www/agendapro/frontend/

echo "Configurando Nginx como proxy inverso..."
cat > /etc/nginx/conf.d/agendapro.conf <<'NGINX'
server {
	listen 80 default_server;
	server_name _;
	root /var/www/agendapro/frontend;
	index index.html;

	location /api/ {
		proxy_pass http://127.0.0.1:3000;
		proxy_http_version 1.1;
		proxy_set_header Host $host;
		proxy_set_header X-Real-IP $remote_addr;
		proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
		proxy_set_header X-Forwarded-Proto $scheme;
	}

	location /health {
		proxy_pass http://127.0.0.1:3000;
		proxy_http_version 1.1;
		proxy_set_header Host $host;
	}

	location / {
		try_files $uri $uri/ /index.html;
	}
}
NGINX

rm -f /etc/nginx/conf.d/default.conf
systemctl enable nginx
systemctl restart nginx

echo "Iniciando backend con PM2 como ec2-user (no root)..."
export PATH=/usr/local/bin:/usr/bin:/bin:$PATH
sudo -u ec2-user env HOME=/home/ec2-user PATH=/usr/local/bin:/usr/bin:/bin:$PATH pm2 start /opt/agendapro/backend/src/server.js --name agendapro --update-env

echo "Configurando persistencia de PM2 para ec2-user..."
sudo env PATH=/usr/local/bin:/usr/bin:/bin:$PATH pm2 startup systemd -u ec2-user --hp /home/ec2-user
sudo -u ec2-user env HOME=/home/ec2-user PATH=/usr/local/bin:/usr/bin:/bin:$PATH pm2 save

echo "=== Despliegue completado exitosamente ==="