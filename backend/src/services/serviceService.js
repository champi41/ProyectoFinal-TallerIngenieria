const {
  PutCommand,
  GetCommand,
  UpdateCommand,
  DeleteCommand,
  ScanCommand,
} = require("@aws-sdk/lib-dynamodb");
const HttpError = require("../utils/httpError");
const { ddb, dynamoTableName } = require("../config/aws");

const SERVICE_PREFIX = "SERVICE#";
const SCHEDULE_PREFIX = "SCHEDULE#";

function normalizeService(item) {
  if (!item) return null;
  return {
    id: item.id.replace(SERVICE_PREFIX, ""),
    nombre: item.nombre,
    descripcion: item.descripcion || "",
    duracion: item.duracion,
    precio: item.precio,
    activo: item.activo !== false,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function normalizeWeeklySchedule(item) {
  if (!item) return null;
  return {
    diaSemana: Number(item.id.replace(SCHEDULE_PREFIX, "")),
    horaInicio: item.horaInicio,
    horaFin: item.horaFin,
    activo: item.activo !== false,
  };
}

async function listServices() {
  const result = await ddb.send(
    new ScanCommand({
      TableName: dynamoTableName,
      FilterExpression: "begins_with(#pk, :prefix)",
      ExpressionAttributeNames: { "#pk": "id" },
      ExpressionAttributeValues: { ":prefix": SERVICE_PREFIX },
    })
  );
  return (result.Items || []).map(normalizeService).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

async function getService(id) {
  const result = await ddb.send(
    new GetCommand({
      TableName: dynamoTableName,
      Key: { id: `${SERVICE_PREFIX}${id}` },
    })
  );
  return normalizeService(result.Item);
}

async function createService({ nombre, descripcion, duracion, precio }) {
  if (!nombre || !duracion || precio === undefined) {
    throw new HttpError(400, "nombre, duracion y precio son obligatorios");
  }
  if (Number(duracion) <= 0) {
    throw new HttpError(400, "La duración debe ser mayor a 0");
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const item = {
    id: `${SERVICE_PREFIX}${id}`,
    nombre,
    descripcion: descripcion || "",
    duracion: Number(duracion),
    precio: Number(precio),
    activo: true,
    createdAt: now,
    updatedAt: now,
  };
  await ddb.send(
    new PutCommand({
      TableName: dynamoTableName,
      Item: item,
    })
  );
  return normalizeService(item);
}

async function updateService(id, { nombre, descripcion, duracion, precio, activo }) {
  const existing = await getService(id);
  if (!existing) throw new HttpError(404, "Servicio no encontrado");
  const updates = [];
  const names = {};
  const values = {};
  if (nombre !== undefined) {
    updates.push("#n = :n");
    names["#n"] = "nombre";
    values[":n"] = nombre;
  }
  if (descripcion !== undefined) {
    updates.push("#d = :d");
    names["#d"] = "descripcion";
    values[":d"] = descripcion;
  }
  if (duracion !== undefined) {
    if (Number(duracion) <= 0) {
      throw new HttpError(400, "La duración debe ser mayor a 0");
    }
    updates.push("#dur = :dur");
    names["#dur"] = "duracion";
    values[":dur"] = Number(duracion);
  }
  if (precio !== undefined) {
    updates.push("#p = :p");
    names["#p"] = "precio";
    values[":p"] = Number(precio);
  }
  if (activo !== undefined) {
    updates.push("#a = :a");
    names["#a"] = "activo";
    values[":a"] = activo;
  }
  updates.push("#u = :u");
  names["#u"] = "updatedAt";
  values[":u"] = new Date().toISOString();

  await ddb.send(
    new UpdateCommand({
      TableName: dynamoTableName,
      Key: { id: `${SERVICE_PREFIX}${id}` },
      UpdateExpression: `SET ${updates.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    })
  );
  return getService(id);
}

async function deleteService(id) {
  const existing = await getService(id);
  if (!existing) throw new HttpError(404, "Servicio no encontrado");
  await ddb.send(
    new DeleteCommand({
      TableName: dynamoTableName,
      Key: { id: `${SERVICE_PREFIX}${id}` },
    })
  );
}

async function listWeeklySchedules() {
  const result = await ddb.send(
    new ScanCommand({
      TableName: dynamoTableName,
      FilterExpression: "begins_with(#pk, :prefix)",
      ExpressionAttributeNames: { "#pk": "id" },
      ExpressionAttributeValues: { ":prefix": SCHEDULE_PREFIX },
    })
  );
  return (result.Items || []).map(normalizeWeeklySchedule).sort((a, b) => a.diaSemana - b.diaSemana);
}

async function upsertWeeklySchedule({ diaSemana, horaInicio, horaFin, activo = true }) {
  if (diaSemana === undefined || diaSemana < 0 || diaSemana > 6) {
    throw new HttpError(400, "diaSemana debe estar entre 0 (Domingo) y 6 (Sábado)");
  }
  if (!horaInicio || !horaFin) {
    throw new HttpError(400, "horaInicio y horaFin son obligatorios");
  }
  const item = {
    id: `${SCHEDULE_PREFIX}${diaSemana}`,
    diaSemana,
    horaInicio,
    horaFin,
    activo,
    updatedAt: new Date().toISOString(),
  };
  await ddb.send(
    new PutCommand({
      TableName: dynamoTableName,
      Item: item,
    })
  );
  return normalizeWeeklySchedule(item);
}

async function deleteWeeklySchedule(diaSemana) {
  await ddb.send(
    new DeleteCommand({
      TableName: dynamoTableName,
      Key: { id: `${SCHEDULE_PREFIX}${diaSemana}` },
    })
  );
}

async function generateSlotsForService(serviceId, startDate, endDate) {
  const service = await getService(serviceId);
  if (!service) throw new HttpError(404, "Servicio no encontrado");
  const schedules = await listWeeklySchedules();
  const activeSchedules = schedules.filter((s) => s.activo);
  if (activeSchedules.length === 0) {
    return { created: 0, skipped: 0, message: "No hay horarios activos configurados" };
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  let created = 0;
  let skipped = 0;

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dayOfWeek = d.getDay();
    const schedule = activeSchedules.find((s) => s.diaSemana === dayOfWeek);
    if (!schedule) continue;

    const fecha = d.toISOString().split("T")[0];
    const startHour = parseInt(schedule.horaInicio.split(":")[0], 10);
    const startMin = parseInt(schedule.horaInicio.split(":")[1], 10);
    const endHour = parseInt(schedule.horaFin.split(":")[0], 10);
    const endMin = parseInt(schedule.horaFin.split(":")[1], 10);

    let currentHour = startHour;
    let currentMin = startMin;

    while (
      currentHour < endHour ||
      (currentHour === endHour && currentMin < endMin)
    ) {
      const hora = `${String(currentHour).padStart(2, "0")}:${String(currentMin).padStart(2, "0")}`;
      const slotId = `${fecha}#${hora}`;

      try {
        await ddb.send(
          new PutCommand({
            TableName: dynamoTableName,
            Item: {
              id: slotId,
              fecha,
              hora,
              clienteNombre: "",
              clienteEmail: "",
              clienteTelefono: "",
              servicio: service.nombre,
              estado: "disponible",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            ConditionExpression: "attribute_not_exists(id)",
          })
        );
        created++;
      } catch (e) {
        if (e.name === "ConditionalCheckFailedException") {
          skipped++;
        } else {
          throw e;
        }
      }

      currentMin += service.duracion;
      if (currentMin >= 60) {
        currentHour += Math.floor(currentMin / 60);
        currentMin = currentMin % 60;
      }
    }
  }
  return { created, skipped };
}

async function generateSlotsForAllServices(startDate, endDate) {
  const services = await listServices();
  let totalCreated = 0;
  let totalSkipped = 0;
  for (const service of services) {
    if (!service.activo) continue;
    const result = await generateSlotsForService(service.id, startDate, endDate);
    totalCreated += result.created;
    totalSkipped += result.skipped;
  }
  return { created: totalCreated, skipped: totalSkipped };
}

module.exports = {
  listServices,
  getService,
  createService,
  updateService,
  deleteService,
  listWeeklySchedules,
  upsertWeeklySchedule,
  deleteWeeklySchedule,
  generateSlotsForService,
  generateSlotsForAllServices,
};