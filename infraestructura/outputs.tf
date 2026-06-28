output "vpc_id" {
  description = "ID de la VPC principal"
  value       = aws_vpc.main.id
}

output "subnet_id" {
  description = "ID de la subred pública"
  value       = aws_subnet.public.id
}

output "ec2_public_ip" {
  description = "IP pública de la instancia EC2 (servidor web)"
  value       = aws_instance.web.public_ip
}

output "ec2_public_dns" {
  description = "DNS público de la instancia EC2"
  value       = aws_instance.web.public_dns
}

output "web_url" {
  description = "URL para acceder a la aplicación web"
  value       = "http://${aws_instance.web.public_ip}"
}

output "s3_bucket_name" {
  description = "Nombre del bucket S3 para assets estáticos"
  value       = aws_s3_bucket.assets.bucket
}

output "s3_bucket_arn" {
  description = "ARN del bucket S3"
  value       = aws_s3_bucket.assets.arn
}
