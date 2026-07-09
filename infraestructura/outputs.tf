output "vpc_id" {
  description = "ID de la VPC principal"
  value       = aws_vpc.main.id
}

output "ec2_public_ip" {
  description = "IP publica de la instancia EC2"
  value       = aws_instance.web.public_ip
}

output "web_url" {
  description = "URL para acceder a la aplicacion"
  value       = "http://${aws_instance.web.public_ip}:3000"
}

output "dynamodb_table" {
  description = "Nombre de la tabla DynamoDB"
  value       = aws_dynamodb_table.reservas.name
}

output "s3_bucket_name" {
  description = "Nombre del bucket S3"
  value       = aws_s3_bucket.assets.bucket
}

output "iam_role_arn" {
  description = "ARN del rol IAM asignado a la EC2"
  value       = aws_iam_role.ec2_role.arn
}

output "cloudwatch_alarm" {
  description = "Nombre de la alarma de CloudWatch"
  value       = aws_cloudwatch_metric_alarm.cpu_alto.alarm_name
}
