variable "region" {
  type        = string
  description = "Región de AWS donde se desplegará la infraestructura"
  default     = "us-east-1"
}

variable "project" {
  type        = string
  description = "Nombre del proyecto, usado como prefijo en todos los recursos"
  default     = "agendapro"
}

variable "environment" {
  type        = string
  description = "Ambiente de despliegue (dev, staging, prod)"
  default     = "dev"
}

# REDES (Multi-AZ requerida para el ALB)

variable "vpc_cidr" {
  type        = string
  description = "Bloque CIDR de la VPC principal"
  default     = "10.0.0.0/16"
}

variable "public_subnet_1_cidr" {
  type        = string
  description = "Bloque CIDR para la subred pública 1 (AZ A)"
  default     = "10.0.10.0/24"
}

variable "public_subnet_2_cidr" {
  type        = string
  description = "Bloque CIDR para la subred pública 2 (AZ B)"
  default     = "10.0.20.0/24"
}

variable "az_1" {
  type        = string
  description = "Primera zona de disponibilidad"
  default     = "us-east-1a"
}

variable "az_2" {
  type        = string
  description = "Segunda zona de disponibilidad"
  default     = "us-east-1b"
}

# ECS FARGATE - DIMENSIONAMIENTO Y PUERTOS

variable "fargate_cpu" {
  type        = string
  description = "Unidades de CPU para las tareas de ECS (256 = 0.25 vCPU)"
  default     = "256"
}

variable "fargate_memory" {
  type        = string
  description = "Memoria para las tareas de ECS en MB"
  default     = "512"
}

variable "backend_port" {
  type        = number
  description = "Puerto en el que escucha el contenedor del Backend"
  default     = 3000
}

variable "frontend_port" {
  type        = number
  description = "Puerto en el que escucha el contenedor del Frontend (Nginx)"
  default     = 80
}

# CONFIGURACIÓN DE LA APP (SECRETOS Y CREDENCIALES)

variable "professional_username" {
  type        = string
  description = "Usuario para el panel del profesional"
  default     = "profesional"
}

variable "professional_password" {
  type        = string
  description = "Contraseña para el panel del profesional"
  default     = "AgendaPro2026!"
  sensitive   = true
}

variable "jwt_secret" {
  type        = string
  description = "Secreto para firmar tokens del panel profesional"
  default     = "change-me-agendapro-jwt-secret"
  sensitive   = true
}

variable "s3_bucket_name" {
  type        = string
  description = "Nombre del bucket S3 para assets (opcional, si queda vacío se autogenera)"
  default     = ""
}

# NOTIFICACIONES Y ALERTAS (SNS & LAMBDA)

variable "alarm_email" {
  type        = string
  description = "Email que recibirá las notificaciones de reservas y alertas de CloudWatch"
  default     = "benjaminignacio.tabilo@alumnos.ulagos.cl"
}
variable "frontend_bucket_name" {
  type        = string
  description = "Nombre único para el bucket S3 del frontend"
  default     = "agendapro-frontend-web-dev" # Cambia esto por un nombre único si es necesario
}