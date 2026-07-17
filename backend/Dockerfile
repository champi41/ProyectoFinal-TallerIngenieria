# 1. Usar una imagen base oficial y ligera de Node.js v20
FROM node:20-alpine

# 2. Crear y definir el directorio de trabajo dentro del contenedor
WORKDIR /usr/src/app

# 3. Copiar los archivos de definición de dependencias
COPY package*.json ./

# 4. Instalar solo las dependencias de producción para ahorrar espacio y optimizar velocidad
RUN npm install --omit=dev

# 5. Copiar el resto del código fuente del backend
COPY . .

# 6. Exponer el puerto en el que corre tu aplicación (definido en tus variables como 3000)
EXPOSE 3000

# 7. Comando por defecto para iniciar el servidor de Express
CMD ["node", "src/server.js"]