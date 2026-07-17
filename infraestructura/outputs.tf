output "vpc_id" {
  description = "ID de la VPC"
  value       = aws_vpc.main.id
}

output "ecr_repository_backend_url" {
  description = "URL del ECR para el Backend"
  value       = aws_ecr_repository.backend.repository_url
}

output "cloudfront_domain_name" {
  description = "URL del CloudFront (Usa HTTPS)"
  value       = aws_cloudfront_distribution.cdn.domain_name
}

output "web_url" {
  description = "URL Principal de Acceso (HTTPS)"
  value       = "https://${aws_cloudfront_distribution.cdn.domain_name}"
}

output "frontend_s3_bucket" {
  description = "Bucket S3 donde reside el Frontend"
  value       = aws_s3_bucket.frontend.id
}

output "dynamodb_table" {
  description = "Tabla de Reservas"
  value       = aws_dynamodb_table.reservas.name
}

output "lambda_function_arn" {
  description = "ARN de la Lambda"
  value       = aws_lambda_function.notificador.arn
}

output "sns_topic_arn" {
  description = "ARN del Topic SNS"
  value       = aws_sns_topic.alertas.arn
}