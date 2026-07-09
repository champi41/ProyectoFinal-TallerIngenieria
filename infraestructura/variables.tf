variable "region" {
  type        = string
  description = "Region AWS donde se desplegara la infraestructura"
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

variable "vpc_cidr" {
  type        = string
  description = "Bloque CIDR de la VPC principal"
  default     = "10.0.0.0/16"
}

variable "subnet_cidr" {
  type        = string
  description = "Bloque CIDR de la subred publica"
  default     = "10.0.1.0/24"
}

variable "availability_zone" {
  type        = string
  description = "Zona de disponibilidad para la subred"
  default     = "us-east-1a"
}

variable "instance_type" {
  type        = string
  description = "Tipo de instancia EC2 para el servidor web"
  default     = "t3.micro"
}

variable "ami_id" {
  type        = string
  description = "AMI de Amazon Linux 2023 para la instancia EC2"
  default     = "ami-0c02fb55956c7d316"
}

variable "alarm_email" {
  type        = string
  description = "Email para recibir alertas de CloudWatch"
  default     = "admin@agendapro.cl"
}
