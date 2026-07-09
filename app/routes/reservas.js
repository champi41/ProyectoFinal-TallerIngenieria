const express = require("express");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  ScanCommand,
  UpdateCommand,
} = require("@aws-sdk/lib-dynamodb");

const router = express.Router();

// Cliente DynamoDB — usa el rol IAM de la EC2, sin credenciales hardcodeadas
const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
const dynamo = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.DYNAMODB_TABLE || "agendapro-reservas";

// GET /api/reservas — listar todas las reservas activas
router.get("/", async (req, res) => {
  try {
    const result = await dynamo.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: "#estado <> :cancelada",
        ExpressionAttributeNames: { "#estado": "estado" },
        ExpressionAttributeValues: { ":cancelada": "cancelada" },
      })
    );
    res.json(result.Items || []);
  } catch (error) {
    console.error("Error al listar reservas:", error);
    res.status(500).json({ error: "Error al obtener reservas" });
  }
});

// POST /api/reservas — crear nueva reserva
router.post("/", async (req, res) => {
  try {
    const { nombre, email, servicio, fecha, hora } = req.body;

    if (!nombre || !email || !servicio || !fecha || !hora) {
      return res.status(400).json({ error: "Todos los campos son obligatorios" });
    }

    // Verificar conflicto de horario
    const existing = await dynamo.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: "fecha = :fecha AND hora = :hora AND #estado <> :cancelada",
        ExpressionAttributeNames: { "#estado": "estado" },
        ExpressionAttributeValues: {
          ":fecha": fecha,
          ":hora": hora,
          ":cancelada": "cancelada",
        },
      })
    );

    if (existing.Items && existing.Items.length > 0) {
      return res.status(409).json({ error: "Ya existe una reserva para esa fecha y hora" });
    }

    const nuevaReserva = {
      id: Date.now().toString(),
      nombre,
      email,
      servicio,
      fecha,
      hora,
      estado: "confirmada",
      creadoEn: new Date().toISOString(),
    };

    await dynamo.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: nuevaReserva,
      })
    );

    res.status(201).json(nuevaReserva);
  } catch (error) {
    console.error("Error al crear reserva:", error);
    res.status(500).json({ error: "Error al crear reserva" });
  }
});

// DELETE /api/reservas/:id — cancelar reserva
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    await dynamo.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { id },
        UpdateExpression: "SET #estado = :cancelada",
        ExpressionAttributeNames: { "#estado": "estado" },
        ExpressionAttributeValues: { ":cancelada": "cancelada" },
      })
    );

    res.json({ mensaje: "Reserva cancelada exitosamente" });
  } catch (error) {
    console.error("Error al cancelar reserva:", error);
    res.status(500).json({ error: "Error al cancelar reserva" });
  }
});

module.exports = router;
