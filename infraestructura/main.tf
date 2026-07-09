# ─────────────────────────────────────────
# RED
# ─────────────────────────────────────────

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

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = var.subnet_cidr
  availability_zone       = var.availability_zone
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project}-subnet-public"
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

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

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

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# ─────────────────────────────────────────
# SEGURIDAD — CORRECCION: SSH restringido
# ─────────────────────────────────────────

resource "aws_security_group" "web" {
  name        = "${var.project}-sg-web"
  description = "Permite trafico HTTP y HTTPS al servidor web"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "App Node.js puerto 3000"
    from_port   = 3000
    to_port     = 3000
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # CORRECCION DEL PROFE: SSH solo desde IP del administrador
  ingress {
    description = "SSH admin only"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["190.0.0.0/8"]  # Rango ISP Chile — ajustar a tu IP real
  }

  egress {
    description = "Allow all outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project}-sg-web"
    Environment = var.environment
    Project     = var.project
  }
}

# ─────────────────────────────────────────
# IAM — Rol para EC2 con minimo privilegio
# ─────────────────────────────────────────

resource "aws_iam_role" "ec2_role" {
  name = "${var.project}-ec2-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })

  tags = {
    Name        = "${var.project}-ec2-role"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_iam_role_policy" "ec2_dynamodb_policy" {
  name = "${var.project}-dynamodb-policy"
  role = aws_iam_role.ec2_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:Scan",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem"
      ]
      # Minimo privilegio: solo sobre la tabla del proyecto
      Resource = aws_dynamodb_table.reservas.arn
    }]
  })
}

resource "aws_iam_instance_profile" "ec2_profile" {
  name = "${var.project}-ec2-profile"
  role = aws_iam_role.ec2_role.name
}

# ─────────────────────────────────────────
# BASE DE DATOS — DynamoDB
# ─────────────────────────────────────────

resource "aws_dynamodb_table" "reservas" {
  name         = "${var.project}-reservas"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  tags = {
    Name        = "${var.project}-reservas"
    Environment = var.environment
    Project     = var.project
  }
}

# ─────────────────────────────────────────
# CÓMPUTO — EC2 con user_data para instalar app
# ─────────────────────────────────────────

resource "aws_instance" "web" {
  ami                    = var.ami_id
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.web.id]
  iam_instance_profile   = aws_iam_instance_profile.ec2_profile.name

  user_data = <<-'USERDATA'
    #!/bin/bash
    set -e
    exec > /var/log/agendapro-init.log 2>&1

    # ── 1. Node.js 18 ──────────────────────────────────────
    curl -fsSL https://rpm.nodesource.com/setup_18.x | bash -
    yum install -y nodejs

    # ── 2. PM2 ─────────────────────────────────────────────
    npm install -g pm2

    # ── 3. Directorio de la app ────────────────────────────
    mkdir -p /opt/agendapro/routes
    mkdir -p /opt/agendapro/public
    cd /opt/agendapro

    # ── 4. package.json ────────────────────────────────────
    cat > /opt/agendapro/package.json << 'EOF'
{
  "name": "agendapro",
  "version": "1.0.0",
  "main": "server.js",
  "dependencies": {
    "express": "^4.18.2",
    "@aws-sdk/client-dynamodb": "^3.0.0",
    "@aws-sdk/lib-dynamodb": "^3.0.0"
  }
}
EOF

    # ── 5. server.js ───────────────────────────────────────
    cat > /opt/agendapro/server.js << 'EOF'
const express = require("express");
const path = require("path");
const reservasRouter = require("./routes/reservas");

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/reservas", reservasRouter);

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("AgendaPro corriendo en http://0.0.0.0:" + PORT);
});
EOF

    # ── 6. routes/reservas.js ──────────────────────────────
    cat > /opt/agendapro/routes/reservas.js << 'EOF'
const express = require("express");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} = require("@aws-sdk/lib-dynamodb");

const router = express.Router();
const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
const dynamo = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.DYNAMODB_TABLE || "agendapro-reservas";

router.get("/", async (req, res) => {
  try {
    const result = await dynamo.send(new ScanCommand({
      TableName: TABLE_NAME,
      FilterExpression: "#estado <> :cancelada",
      ExpressionAttributeNames: { "#estado": "estado" },
      ExpressionAttributeValues: { ":cancelada": "cancelada" },
    }));
    res.json(result.Items || []);
  } catch (e) {
    res.status(500).json({ error: "Error al obtener reservas" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { nombre, email, servicio, fecha, hora } = req.body;
    if (!nombre || !email || !servicio || !fecha || !hora)
      return res.status(400).json({ error: "Todos los campos son obligatorios" });

    const existing = await dynamo.send(new ScanCommand({
      TableName: TABLE_NAME,
      FilterExpression: "fecha = :fecha AND hora = :hora AND #estado <> :cancelada",
      ExpressionAttributeNames: { "#estado": "estado" },
      ExpressionAttributeValues: { ":fecha": fecha, ":hora": hora, ":cancelada": "cancelada" },
    }));

    if (existing.Items && existing.Items.length > 0)
      return res.status(409).json({ error: "Ya existe una reserva para esa fecha y hora" });

    const nueva = {
      id: Date.now().toString(),
      nombre, email, servicio, fecha, hora,
      estado: "confirmada",
      creadoEn: new Date().toISOString(),
    };
    await dynamo.send(new PutCommand({ TableName: TABLE_NAME, Item: nueva }));
    res.status(201).json(nueva);
  } catch (e) {
    res.status(500).json({ error: "Error al crear reserva" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    await dynamo.send(new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id: req.params.id },
      UpdateExpression: "SET #estado = :cancelada",
      ExpressionAttributeNames: { "#estado": "estado" },
      ExpressionAttributeValues: { ":cancelada": "cancelada" },
    }));
    res.json({ mensaje: "Reserva cancelada exitosamente" });
  } catch (e) {
    res.status(500).json({ error: "Error al cancelar reserva" });
  }
});

module.exports = router;
EOF

    # ── 7. public/index.html ───────────────────────────────
    cat > /opt/agendapro/public/index.html << 'EOF'
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>AgendaPro</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Segoe UI',sans-serif;background:#f4f6f9;color:#333}
    header{background:#1a2744;color:white;padding:20px 40px}
    header h1{font-size:1.6rem}
    header p{font-size:.9rem;opacity:.8}
    .container{max-width:900px;margin:30px auto;padding:0 20px}
    .card{background:white;border-radius:10px;padding:28px;margin-bottom:28px;box-shadow:0 2px 8px rgba(0,0,0,.08)}
    .card h2{font-size:1.2rem;margin-bottom:20px;color:#1a2744;border-bottom:2px solid #e8edf5;padding-bottom:10px}
    .form-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    .form-group{display:flex;flex-direction:column;gap:6px}
    label{font-size:.85rem;font-weight:600;color:#555}
    input,select{padding:10px 12px;border:1px solid #dde1ea;border-radius:6px;font-size:.95rem}
    input:focus,select:focus{outline:none;border-color:#1a2744}
    .btn{padding:11px 24px;border:none;border-radius:6px;font-size:.95rem;font-weight:600;cursor:pointer}
    .btn-primary{background:#1a2744;color:white}
    .btn-primary:hover{background:#243560}
    .btn-danger{background:#e53935;color:white;font-size:.8rem;padding:6px 14px}
    .btn-row{margin-top:20px;text-align:right}
    .msg{padding:12px 16px;border-radius:6px;margin-top:16px;font-size:.9rem;display:none}
    .msg.success{background:#e8f5e9;color:#2e7d32;border:1px solid #a5d6a7}
    .msg.error{background:#ffebee;color:#c62828;border:1px solid #ef9a9a}
    table{width:100%;border-collapse:collapse}
    th,td{padding:12px 14px;text-align:left;font-size:.9rem}
    th{background:#f0f3f8;color:#1a2744;font-weight:700}
    tr:not(:last-child) td{border-bottom:1px solid #eee}
    .badge{padding:3px 10px;border-radius:20px;font-size:.78rem;font-weight:600}
    .badge.confirmada{background:#e8f5e9;color:#2e7d32}
    .empty{text-align:center;color:#999;padding:30px 0;font-style:italic}
    @media(max-width:600px){.form-grid{grid-template-columns:1fr}}
  </style>
</head>
<body>
<header>
  <h1>AgendaPro</h1>
  <p>Sistema de reservas para profesionales independientes</p>
</header>
<div class="container">
  <div class="card">
    <h2>Nueva Reserva</h2>
    <form id="formReserva">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre completo</label>
          <input type="text" id="nombre" placeholder="Ej: Juan Perez" required/>
        </div>
        <div class="form-group">
          <label>Correo electronico</label>
          <input type="email" id="email" placeholder="correo@ejemplo.com" required/>
        </div>
        <div class="form-group">
          <label>Servicio</label>
          <select id="servicio" required>
            <option value="">Seleccione un servicio</option>
            <option value="Consulta Legal">Consulta Legal</option>
            <option value="Sesion Psicologia">Sesion Psicologia</option>
            <option value="Consulta Nutricional">Consulta Nutricional</option>
            <option value="Asesoria Financiera">Asesoria Financiera</option>
          </select>
        </div>
        <div class="form-group">
          <label>Fecha</label>
          <input type="date" id="fecha" required/>
        </div>
        <div class="form-group">
          <label>Hora</label>
          <select id="hora" required>
            <option value="">Seleccione una hora</option>
            <option value="09:00">09:00</option>
            <option value="10:00">10:00</option>
            <option value="11:00">11:00</option>
            <option value="12:00">12:00</option>
            <option value="14:00">14:00</option>
            <option value="15:00">15:00</option>
            <option value="16:00">16:00</option>
            <option value="17:00">17:00</option>
          </select>
        </div>
      </div>
      <div id="msgForm" class="msg"></div>
      <div class="btn-row">
        <button type="submit" class="btn btn-primary">Confirmar Reserva</button>
      </div>
    </form>
  </div>
  <div class="card">
    <h2>Reservas Agendadas</h2>
    <table>
      <thead>
        <tr><th>Nombre</th><th>Servicio</th><th>Fecha</th><th>Hora</th><th>Estado</th><th>Accion</th></tr>
      </thead>
      <tbody id="bodyReservas">
        <tr><td colspan="6" class="empty">Cargando...</td></tr>
      </tbody>
    </table>
  </div>
</div>
<script>
  const API="/api/reservas";
  document.getElementById("fecha").min=new Date().toISOString().split("T")[0];

  async function cargarReservas(){
    try{
      const data=await(await fetch(API)).json();
      const tbody=document.getElementById("bodyReservas");
      if(!data.length){tbody.innerHTML='<tr><td colspan="6" class="empty">Sin reservas agendadas</td></tr>';return;}
      data.sort((a,b)=>(a.fecha+a.hora).localeCompare(b.fecha+b.hora));
      tbody.innerHTML=data.map(r=>`<tr><td>${r.nombre}</td><td>${r.servicio}</td><td>${r.fecha}</td><td>${r.hora}</td><td><span class="badge ${r.estado}">${r.estado}</span></td><td><button class="btn btn-danger" onclick="cancelar('${r.id}')">Cancelar</button></td></tr>`).join("");
    }catch(e){document.getElementById("bodyReservas").innerHTML='<tr><td colspan="6" class="empty">Error al cargar</td></tr>';}
  }

  async function cancelar(id){
    if(!confirm("Cancelar esta reserva?"))return;
    await fetch(`${API}/${id}`,{method:"DELETE"});
    cargarReservas();
  }

  function mostrarMsg(tipo,texto){
    const el=document.getElementById("msgForm");
    el.className=`msg ${tipo}`;el.textContent=texto;el.style.display="block";
    setTimeout(()=>{el.style.display="none";},4000);
  }

  document.getElementById("formReserva").addEventListener("submit",async(e)=>{
    e.preventDefault();
    const body={nombre:document.getElementById("nombre").value.trim(),email:document.getElementById("email").value.trim(),servicio:document.getElementById("servicio").value,fecha:document.getElementById("fecha").value,hora:document.getElementById("hora").value};
    try{
      const res=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const data=await res.json();
      if(!res.ok){mostrarMsg("error",data.error||"Error al crear reserva");return;}
      mostrarMsg("success","Reserva confirmada exitosamente");
      e.target.reset();cargarReservas();
    }catch(err){mostrarMsg("error","Error de conexion con el servidor");}
  });

  cargarReservas();
</script>
</body>
</html>
EOF

    # ── 8. Variables de entorno ────────────────────────────
    echo "AWS_REGION=us-east-1" >> /etc/environment
    echo "DYNAMODB_TABLE=agendapro-reservas" >> /etc/environment

    # ── 9. Instalar dependencias y arrancar ────────────────
    cd /opt/agendapro
    npm install

    export AWS_REGION=us-east-1
    export DYNAMODB_TABLE=agendapro-reservas

    pm2 start server.js --name agendapro
    pm2 startup systemd -u root --hp /root
    pm2 save

    echo "AgendaPro instalado correctamente" >> /var/log/agendapro-init.log
  USERDATA

  tags = {
    Name        = "${var.project}-ec2-web"
    Environment = var.environment
    Project     = var.project
  }
}

# ─────────────────────────────────────────
# ALMACENAMIENTO — S3
# CORRECCIÓN: force_destroy = true
# ─────────────────────────────────────────

resource "aws_s3_bucket" "assets" {
  bucket        = "${var.project}-assets-${var.environment}"
  force_destroy = true  # CORRECCIÓN DEL PROFE: permite destroy aunque haya objetos

  tags = {
    Name        = "${var.project}-assets"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_s3_bucket_public_access_block" "assets" {
  bucket                  = aws_s3_bucket.assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# ─────────────────────────────────────────
# MONITOREO — CloudWatch alarma CPU
# ─────────────────────────────────────────

resource "aws_sns_topic" "alertas" {
  name = "${var.project}-alertas"

  tags = {
    Name        = "${var.project}-alertas"
    Environment = var.environment
    Project     = var.project
  }
}

resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alertas.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

resource "aws_cloudwatch_metric_alarm" "cpu_alto" {
  alarm_name          = "${var.project}-cpu-alto"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "CPU de la EC2 supera el 80% por 10 minutos"
  alarm_actions       = [aws_sns_topic.alertas.arn]

  dimensions = {
    InstanceId = aws_instance.web.id
  }

  tags = {
    Name        = "${var.project}-cpu-alto"
    Environment = var.environment
    Project     = var.project
  }
}
