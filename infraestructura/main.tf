# ==========================================
# 1. REDES (VPC, SUBREDS, RUTAS, GATEWAY)
# ==========================================

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "${var.project}-vpc"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name        = "${var.project}-igw"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_subnet" "public_1" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = var.public_subnet_1_cidr
  availability_zone       = var.az_1
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project}-subnet-public-1"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_subnet" "public_2" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = var.public_subnet_2_cidr
  availability_zone       = var.az_2
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project}-subnet-public-2"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_default_route_table" "public" {
  default_route_table_id = aws_vpc.main.default_route_table_id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name        = "${var.project}-rt-public"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_route_table_association" "public_1" {
  subnet_id      = aws_subnet.public_1.id
  route_table_id = aws_default_route_table.public.id
}

resource "aws_route_table_association" "public_2" {
  subnet_id      = aws_subnet.public_2.id
  route_table_id = aws_default_route_table.public.id
}


# ==========================================
# 2. REGISTRO DOCKER (ECR) - SOLO BACKEND
# ==========================================

resource "aws_ecr_repository" "backend" {
  name                 = "${var.project}-backend"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = {
    Name        = "${var.project}-ecr-backend"
    Environment = var.environment
  }
}


# ==========================================
# 3. SEGURIDAD (SECURITY GROUPS)
# ==========================================

# SG para el Balanceador de Carga (ALB)
resource "aws_security_group" "alb" {
  name        = "${var.project}-sg-alb"
  description = "Permite acceso al ALB"
  vpc_id      = aws_vpc.main.id

  # El tráfico vendrá desde el CloudFront de AWS
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project}-sg-alb"
    Environment = var.environment
  }
}

# SG para las tareas ECS del Backend
resource "aws_security_group" "ecs_tasks" {
  name        = "${var.project}-sg-ecs-tasks"
  description = "Permite acceso al backend solo desde el ALB"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port       = var.backend_port
    to_port         = var.backend_port
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project}-sg-ecs-tasks"
    Environment = var.environment
  }
}


# ==========================================
# 4. ROLES DE IAM PARA ECS
# ==========================================

resource "aws_iam_role" "ecs_execution_role" {
  name = "${var.project}-ecs-execution-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ecs_execution_policy" {
  role       = aws_iam_role.ecs_execution_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role" "ecs_task_role" {
  name = "${var.project}-ecs-task-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "ecs_app_policy" {
  name = "${var.project}-app-policy"
  role = aws_iam_role.ecs_task_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "dynamodb:PutItem",
          "dynamodb:GetItem",
          "dynamodb:Query",
          "dynamodb:Scan",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem"
        ]
        Resource = aws_dynamodb_table.reservas.arn
      },
      {
        Effect = "Allow"
        Action = [
          "s3:PutObject",
          "s3:GetObject",
          "s3:ListBucket"
        ]
        Resource = [
          aws_s3_bucket.assets.arn,
          "${aws_s3_bucket.assets.arn}/*"
        ]
      }
    ]
  })
}


# ==========================================
# 5. BASE DE DATOS (DYNAMODB) Con Streams
# ==========================================

resource "aws_dynamodb_table" "reservas" {
  name             = "${var.project}-reservas"
  billing_mode     = "PAY_PER_REQUEST"
  hash_key         = "id"
  stream_enabled   = true
  stream_view_type = "NEW_IMAGE"

  attribute {
    name = "id"
    type = "S"
  }

  tags = {
    Name        = "${var.project}-reservas"
    Environment = var.environment
  }
}


# ==========================================
# 6. GRUPO CLOUD WATCH (LOGS)
# ==========================================

resource "aws_cloudwatch_log_group" "ecs" {
  name              = "/ecs/${var.project}"
  retention_in_days = 7

  tags = {
    Name        = "${var.project}-logs"
    Environment = var.environment
  }
}


# ==========================================
# 7. ECS CLUSTER & TASK DEFINITION (BACKEND)
# ==========================================

resource "aws_ecs_cluster" "main" {
  name = "${var.project}-cluster"

  tags = {
    Name        = "${var.project}-cluster"
    Environment = var.environment
  }
}

resource "aws_ecs_task_definition" "backend" {
  family                   = "${var.project}-backend"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.fargate_cpu
  memory                   = var.fargate_memory
  execution_role_arn       = aws_iam_role.ecs_execution_role.arn
  task_role_arn            = aws_iam_role.ecs_task_role.arn

  container_definitions = jsonencode([{
    name      = "backend"
    image     = "${aws_ecr_repository.backend.repository_url}:latest"
    essential = true
    portMappings = [{
      containerPort = var.backend_port
      hostPort      = var.backend_port
    }]
    environment = [
      { name = "AWS_REGION", value = var.region },
      { name = "DYNAMODB_TABLE", value = aws_dynamodb_table.reservas.name },
      { name = "S3_BUCKET_NAME", value = aws_s3_bucket.assets.bucket },
      { name = "PROFESSIONAL_USERNAME", value = var.professional_username },
      { name = "PROFESSIONAL_PASSWORD", value = var.professional_password },
      { name = "JWT_SECRET", value = var.jwt_secret },
      { name = "PORT", value = tostring(var.backend_port) }
    ]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.ecs.name
        "awslogs-region"        = var.region
        "awslogs-stream-prefix" = "backend"
      }
    }
  }])
}


# ==========================================
# 8. APPLICATION LOAD BALANCER (ALB) - SOLO BACKEND
# ==========================================

resource "aws_lb" "main" {
  name               = "${var.project}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = [aws_subnet.public_1.id, aws_subnet.public_2.id]

  tags = {
    Name        = "${var.project}-alb"
    Environment = var.environment
  }
}

resource "aws_lb_target_group" "backend" {
  name        = "${var.project}-tg-backend"
  port        = var.backend_port
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"

  health_check {
    path                = "/health"
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

# El listener del ALB procesa las llamadas directas que le haga CloudFront
resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.main.arn
  port              = "80"
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }
}


# ==========================================
# 9. SERVICIO ECS (BACKEND)
# ==========================================

resource "aws_ecs_service" "backend" {
  name            = "${var.project}-backend"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.backend.arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = [aws_subnet.public_1.id, aws_subnet.public_2.id]
    security_groups  = [aws_security_group.ecs_tasks.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.backend.arn
    container_name   = "backend"
    container_port   = var.backend_port
  }

  depends_on = [aws_lb_listener.http]
}


# ==========================================
# 10. FRONTEND: S3 BUCKET (HOSTING ESTÁTICO)
# ==========================================

resource "aws_s3_bucket" "frontend" {
  bucket        = var.frontend_bucket_name
  force_destroy = true

  tags = {
    Name        = "${var.project}-frontend-bucket"
    Environment = var.environment
  }
}

# Bloquear todo el acceso público directo a S3 (Queremos que pasen sí o sí por CloudFront)
resource "aws_s3_bucket_public_access_block" "frontend_privacy" {
  bucket                  = aws_s3_bucket.frontend.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Configurar Origin Access Control (OAC) para CloudFront
resource "aws_cloudfront_origin_access_control" "oac" {
  name                              = "${var.project}-oac"
  description                       = "Permite a CloudFront leer de forma segura desde S3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Asignar política S3 para permitir la lectura solo desde CloudFront
resource "aws_s3_bucket_policy" "allow_cloudfront" {
  bucket = aws_s3_bucket.frontend.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowCloudFrontServicePrincipal"
        Effect = "Allow"
        Principal = {
          Service = "cloudfront.amazonaws.com"
        }
        Action   = "s3:GetObject"
        Resource = "${aws_s3_bucket.frontend.arn}/*"
        Condition = {
          StringEquals = {
            "AWS:SourceArn" = aws_cloudfront_distribution.cdn.arn
          }
        }
      }
    ]
  })
}


# ==========================================
# 11. DISTRIBUCIÓN DE CLOUDFRONT (EL ENRUTADOR)
# ==========================================

resource "aws_cloudfront_distribution" "cdn" {
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"

  # ORIGEN 1: El Bucket S3 (Archivos del Frontend)
  origin {
    domain_name              = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_id                = "S3-Frontend"
    origin_access_control_id = aws_cloudfront_origin_access_control.oac.id
  }

  # ORIGEN 2: El ALB (Backend API)
  origin {
    domain_name = aws_lb.main.dns_name
    origin_id   = "ALB-Backend"

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only" # Cambiar a "https-only" si usas certificado SSL en el ALB
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # COMPORTAMIENTO POR DEFECTO: Todo el tráfico va al Frontend (S3)
  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "S3-Frontend"
    viewer_protocol_policy = "redirect-to-https"

    forwarded_values {
      query_string = false
      cookies { forward = "none" }
    }
  }

  # COMPORTAMIENTO PARA LA API:
  ordered_cache_behavior {
    path_pattern     = "/api/*"
    allowed_methods  = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "ALB-Backend"

    forwarded_values {
      query_string = true # Reenvía ?fecha=... etc.

      headers = [
        "Authorization", # Permite que pasen tus tokens JWT
        "Content-Type",
        "Accept",
        "Origin" # Clave para que no falle CORS
      ]

      cookies {
        forward = "all"
      }
    }

    min_ttl                = 0
    default_ttl            = 0
    max_ttl                = 0
    compress               = true
    viewer_protocol_policy = "redirect-to-https"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = {
    Environment = var.environment
  }
}


# ==========================================
# 12. NOTIFICADOR SERVERLESS (LAMBDA + SNS)
# ==========================================

resource "aws_iam_role" "lambda_role" {
  name = "${var.project}-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "lambda_policy" {
  name = "${var.project}-lambda-policy"
  role = aws_iam_role.lambda_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetRecords",
          "dynamodb:GetShardIterator",
          "dynamodb:DescribeStream",
          "dynamodb:ListStreams"
        ]
        Resource = aws_dynamodb_table.reservas.stream_arn
      },
      {
        Effect = "Allow"
        Action = [
          "sns:Publish"
        ]
        Resource = aws_sns_topic.alertas.arn
      },
      {
        Effect = "Allow"
        Action = [
          "ses:SendEmail"
        ]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "arn:aws:logs:*:*:*"
      }
    ]
  })
}

data "archive_file" "lambda_code" {
  type        = "zip"
  output_path = "${path.module}/lambda_function.zip"

  source {
    filename = "index.js"
    content  = <<EOF
const { SNSClient, PublishCommand } = require("@aws-sdk/client-sns");
const sns = new SNSClient({});

exports.handler = async (event) => {
    const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");
    const ses = new SESClient({});
    
    console.log("Procesando evento...", JSON.stringify(event, null, 2));
    
    for (const record of event.Records) {
        if (record.eventName === "INSERT" || record.eventName === "MODIFY") {
            const nuevaImagen = record.dynamodb.NewImage;
            const estado = nuevaImagen.estado ? nuevaImagen.estado.S : "disponible";
            
            if (estado === "reservado") {
                const id = nuevaImagen.id ? nuevaImagen.id.S : "Desconocido";
                const cliente = nuevaImagen.clienteNombre ? nuevaImagen.clienteNombre.S : "Anónimo";
                const clienteEmail = nuevaImagen.clienteEmail ? nuevaImagen.clienteEmail.S : "";
                const servicio = nuevaImagen.servicio ? nuevaImagen.servicio.S : "Servicio general";
                const fecha = nuevaImagen.fecha ? nuevaImagen.fecha.S : "";
                const hora = nuevaImagen.hora ? nuevaImagen.hora.S : "";

                const mensajeAdmin = `¡Nueva Reserva Confirmada!\n\nID: $${id}\nCliente: $${cliente}\nServicio: $${servicio}\nFecha: $${fecha}\nHora: $${hora}`;
                
                try {
                    await sns.send(new PublishCommand({
                        TopicArn: process.env.SNS_TOPIC_ARN,
                        Subject: "AgendaPro - Alerta de Reserva",
                        Message: mensajeAdmin
                    }));
                } catch (error) {
                    console.error("Error enviando notificación SNS:", error);
                }
                
                if (clienteEmail) {
                    const mensajeCliente = `¡Tu reserva ha sido confirmada!\n\nID: $${id}\nServicio: $${servicio}\nFecha: $${fecha}\nHora: $${hora}\nCliente: $${cliente}\nCorreo: $${clienteEmail}\nTelefono: $${nuevaImagen.clienteTelefono ? nuevaImagen.clienteTelefono.S : ""}`;
                    
                    try {
                        await ses.send(new SendEmailCommand({
                            Source: process.env.SES_SOURCE_EMAIL || "noreply@agendapro.cl",
                            Destination: {
                                ToAddresses: [clienteEmail]
                            },
                            Message: {
                                Subject: {
                                    Data: "AgendaPro - Confirmación de Reserva"
                                },
                                Body: {
                                    Text: {
                                        Data: mensajeCliente
                                    }
                                }
                            }
                        }));
                    } catch (error) {
                        console.error("Error enviando correo al cliente:", error);
                    }
                }
            } else if (estado === "eliminado") {
                const id = nuevaImagen.id ? nuevaImagen.id.S : "Desconocido";
                const cliente = nuevaImagen.clienteNombre ? nuevaImagen.clienteNombre.S : "Anónimo";
                const clienteEmail = nuevaImagen.clienteEmail ? nuevaImagen.clienteEmail.S : "";
                const servicio = nuevaImagen.servicio ? nuevaImagen.servicio.S : "Servicio general";
                const fecha = nuevaImagen.fecha ? nuevaImagen.fecha.S : "";
                const hora = nuevaImagen.hora ? nuevaImagen.hora.S : "";

                const mensajeAdmin = `¡Reserva Cancelada!\n\nID: $${id}\nCliente: $${cliente}\nServicio: $${servicio}\nFecha: $${fecha}\nHora: $${hora}`;
                
                try {
                    await sns.send(new PublishCommand({
                        TopicArn: process.env.SNS_TOPIC_ARN,
                        Subject: "AgendaPro - Alerta de Cancelación",
                        Message: mensajeAdmin
                    }));
                } catch (error) {
                    console.error("Error enviando notificación de cancelación:", error);
                }
                
                if (clienteEmail) {
                    const mensajeCliente = `¡Lamentamos informarle que su reserva ha sido cancelada!\n\nID: $${id}\nServicio: $${servicio}\nFecha: $${fecha}\nHora: $${hora}\nCliente: $${cliente}\nCorreo: $${clienteEmail}\nTelefono: $${nuevaImagen.clienteTelefono ? nuevaImagen.clienteTelefono.S : ""}`;
                    
                    try {
                        await ses.send(new SendEmailCommand({
                            Source: process.env.SES_SOURCE_EMAIL || "noreply@agendapro.cl",
                            Destination: {
                                ToAddresses: [clienteEmail]
                            },
                            Message: {
                                Subject: {
                                    Data: "AgendaPro - Cancelación de Reserva"
                                },
                                Body: {
                                    Text: {
                                        Data: mensajeCliente
                                    }
                                }
                            }
                        }));
                    } catch (error) {
                        console.error("Error enviando correo de cancelación al cliente:", error);
                    }
                }
            }
        }
    }
    return { statusCode: 200 };
};
EOF
  }
}

resource "aws_lambda_function" "notificador" {
  filename         = data.archive_file.lambda_code.output_path
  source_code_hash = data.archive_file.lambda_code.output_sha256
  function_name    = "${var.project}-notificador-reservas"
  role             = aws_iam_role.lambda_role.arn
  handler          = "index.handler"
  runtime          = "nodejs20.x"

  environment {
    variables = {
      SNS_TOPIC_ARN    = aws_sns_topic.alertas.arn
      SES_SOURCE_EMAIL = "benjaminignacio.tabilo@alumnos.ulagos.cl"
    }
  }
}

resource "aws_lambda_event_source_mapping" "dynamodb_trigger" {
  event_source_arn  = aws_dynamodb_table.reservas.stream_arn
  function_name     = aws_lambda_function.notificador.arn
  starting_position = "LATEST"
}


# ==========================================
# 13. ALMACENAMIENTO (S3 ASSETS)
# ==========================================

resource "aws_s3_bucket" "assets" {
  bucket        = var.s3_bucket_name != "" ? var.s3_bucket_name : "${var.project}-assets-${var.environment}"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "assets" {
  bucket                  = aws_s3_bucket.assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}


# ==========================================
# 14. MONITOREO & ALERTAS (SNS)
# ==========================================

resource "aws_sns_topic" "alertas" {
  name = "${var.project}-alertas"
}

resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alertas.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}