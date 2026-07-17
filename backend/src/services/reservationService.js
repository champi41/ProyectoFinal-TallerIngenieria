const {
  PutCommand,
  GetCommand,
  UpdateCommand,
  DeleteCommand,
  ScanCommand,
  QueryCommand,
  TransactWriteCommand,
} = require("@aws-sdk/lib-dynamodb");
const HttpError = require("../utils/httpError");
const { ddb, dynamoTableName } = require("../config/aws");

const SERVICE_PREFIX = "SERVICE#";
const SCHEDULE_PREFIX = "SCHEDULE#";

function buildSlotId(fecha, hora) {
  return `${fecha}#${hora}`;
}

function normalizeReservation(item) {
  if (!item) {
    return null;
  }

  return {
    id: item.id,
    fecha: item.fecha,
    hora: item.hora,
    clienteNombre: item.clienteNombre || "",
    clienteEmail: item.clienteEmail || "",
    clienteTelefono: item.clienteTelefono || "",
    servicio: item.servicio || "",
    estado: item.estado,
    createdAt: item.createdAt || "",
    updatedAt: item.updatedAt || "",
  };
}

async function getWeeklySchedules() {
  const result = await ddb.send(
    new ScanCommand({
      TableName: dynamoTableName,
      FilterExpression: "begins_with(#pk, :prefix)",
      ExpressionAttributeNames: { "#pk": "id" },
      ExpressionAttributeValues: { ":prefix": SCHEDULE_PREFIX },
    })
  );
  return (result.Items || []).map((item) => ({
    diaSemana: Number(item.id.replace(SCHEDULE_PREFIX, "")),
    horaInicio: item.horaInicio,
    horaFin: item.horaFin,
    activo: item.activo !== false,
  })).sort((a, b) => a.diaSemana - b.diaSemana);
}

async function getServiceDuration(servicioNombre) {
  const services = await listServices();
  const service = services.find((s) => s.nombre === servicioNombre);
  return service ? service.duracion : 60;
}

async function listAvailableSlots({ fecha, servicio } = {}) {
  if (!fecha) {
    return [];
  }

  const schedules = await getWeeklySchedules();
  
  // Parsear fecha sin timezone: "YYYY-MM-DD" -> dayOfWeek (0=Dom, 6=Sab)
  const [year, month, day] = fecha.split("-").map(Number);
  const dayOfWeek = new Date(year, month - 1, day).getDay();
  
  const daySchedule = schedules.find((s) => s.diaSemana === dayOfWeek && s.activo);

  if (!daySchedule) {
    return [];
  }

  const [startHour, startMin] = daySchedule.horaInicio.split(":").map(Number);
  const [endHour, endMin] = daySchedule.horaFin.split(":").map(Number);
  const startMinutes = startHour * 60 + startMin;
  const endMinutes = endHour * 60 + endMin;

  // Verificar si la fecha es hoy para filtrar horas pasadas
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const isToday = fecha === todayStr;
  const currentMinutes = isToday ? today.getHours() * 60 + today.getMinutes() : -1;

  const serviceDuration = servicio ? await getServiceDuration(servicio) : 60;
  const blocksNeeded = Math.ceil(serviceDuration / 60);

  const existingSlots = await ddb.send(
    new ScanCommand({
      TableName: dynamoTableName,
      FilterExpression: "#fecha = :fecha AND #estado IN (:disp, :res, :can)",
      ExpressionAttributeNames: {
        "#fecha": "fecha",
        "#estado": "estado",
      },
      ExpressionAttributeValues: {
        ":fecha": fecha,
        ":disp": "disponible",
        ":res": "reservado",
        ":can": "cancelada",
      },
    })
  );

  const bookedHours = new Set();
  (existingSlots.Items || []).forEach((item) => {
    if (item.hora) {
      bookedHours.add(item.hora);
    }
  });

  const slots = [];
  for (let m = startMinutes; m < endMinutes; m += 60) {
    // Filtrar horas que ya pasaron hoy
    if (isToday && m < currentMinutes) {
      continue;
    }
    const h = Math.floor(m / 60).toString().padStart(2, "0");
    const min = (m % 60).toString().padStart(2, "0");
    const hora = `${h}:${min}`;

    // Verificar que todos los bloques consecutivos necesarios estén libres
    let allFree = true;
    for (let b = 0; b < blocksNeeded; b++) {
      const checkMinutes = m + b * 60;
      if (checkMinutes >= endMinutes) {
        allFree = false;
        break;
      }
      const checkHour = Math.floor(checkMinutes / 60).toString().padStart(2, "0");
      const checkMin = (checkMinutes % 60).toString().padStart(2, "0");
      const checkHora = `${checkHour}:${checkMin}`;
      if (bookedHours.has(checkHora)) {
        allFree = false;
        break;
      }
    }

    if (allFree) {
      const id = buildSlotId(fecha, hora);
      slots.push({
        id,
        fecha,
        hora,
        clienteNombre: "",
        clienteEmail: "",
        clienteTelefono: "",
        servicio: servicio || "",
        estado: "disponible",
        duracion: serviceDuration,
        bloques: blocksNeeded,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }

  return slots;
}

async function createAvailabilitySlot({ fecha, hora, servicio }) {
  if (!fecha || !hora || !servicio) {
    throw new HttpError(400, "fecha, hora y servicio son obligatorios");
  }

  const id = buildSlotId(fecha, hora);

  try {
    await ddb.send(
      new PutCommand({
        TableName: dynamoTableName,
        Item: {
          id,
          fecha,
          hora,
          clienteNombre: "",
          clienteEmail: "",
          clienteTelefono: "",
          servicio,
          estado: "disponible",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ConditionExpression: "attribute_not_exists(id)",
      }),
    );
  } catch (error) {
    if (error.name === "ConditionalCheckFailedException") {
      throw new HttpError(409, "Ya existe un bloque para esa fecha y hora");
    }

    throw error;
  }

  return getSlotById(id);
}

async function getSlotById(id) {
  const result = await ddb.send(
    new GetCommand({
      TableName: dynamoTableName,
      Key: { id },
    }),
  );

  return normalizeReservation(result.Item);
}

async function reserveSlot({
  fecha,
  hora,
  clienteNombre,
  clienteEmail,
  clienteTelefono,
  servicio,
}) {
  if (
    !fecha ||
    !hora ||
    !clienteNombre ||
    !clienteEmail ||
    !clienteTelefono ||
    !servicio
  ) {
    throw new HttpError(400, "Todos los campos son obligatorios");
  }

  const serviceDuration = await getServiceDuration(servicio);
  const blocksNeeded = Math.ceil(serviceDuration / 60);

  const schedules = await getWeeklySchedules();
  const [year, month, day] = fecha.split("-").map(Number);
  const dayOfWeek = new Date(year, month - 1, day).getDay();
  const daySchedule = schedules.find((s) => s.diaSemana === dayOfWeek && s.activo);

  if (!daySchedule) {
    throw new HttpError(400, "No hay horario disponible para ese día");
  }

  const [startHour, startMin] = daySchedule.horaInicio.split(":").map(Number);
  const [endHour, endMin] = daySchedule.horaFin.split(":").map(Number);
  const [slotHour, slotMin] = hora.split(":").map(Number);
  const slotMinutes = slotHour * 60 + slotMin;
  const startMinutes = startHour * 60 + startMin;
  const endMinutes = endHour * 60 + endMin;

  if (slotMinutes < startMinutes || slotMinutes >= endMinutes) {
    throw new HttpError(400, "Esa hora está fuera del horario de atención");
  }

  if (slotMinutes + blocksNeeded * 60 > endMinutes) {
    throw new HttpError(400, "El servicio excede el horario de atención");
  }

  // Verificar que todos los bloques necesarios estén disponibles
  const slotsToReserve = [];
  for (let b = 0; b < blocksNeeded; b++) {
    const blockMinutes = slotMinutes + b * 60;
    const h = Math.floor(blockMinutes / 60).toString().padStart(2, "0");
    const m = (blockMinutes % 60).toString().padStart(2, "0");
    const blockHora = `${h}:${m}`;
    const blockId = buildSlotId(fecha, blockHora);
    slotsToReserve.push({ id: blockId, fecha, hora: blockHora });
  }

  // Verificar que todos estén disponibles (auto-crear si no existen pero están en horario válido)
  for (const slot of slotsToReserve) {
    let current = await getSlotById(slot.id);
    
    // Si no existe pero está dentro del horario válido, crearlo automáticamente
    if (!current) {
      const id = buildSlotId(slot.fecha, slot.hora);
      try {
        await ddb.send(
          new PutCommand({
            TableName: dynamoTableName,
            Item: {
              id,
              fecha: slot.fecha,
              hora: slot.hora,
              clienteNombre: "",
              clienteEmail: "",
              clienteTelefono: "",
              servicio: "",
              estado: "disponible",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            ConditionExpression: "attribute_not_exists(id)",
          }),
        );
        current = await getSlotById(slot.id);
      } catch (error) {
        if (error.name === "ConditionalCheckFailedException") {
          // Otro proceso lo creó, volver a leer
          current = await getSlotById(slot.id);
        } else {
          throw error;
        }
      }
    }
    
    if (current.estado !== "disponible") {
      throw new HttpError(409, `El bloque ${slot.hora} ya está ocupado`);
    }
  }

  // Reservar todos los bloques en una transacción
  const updatedAt = new Date().toISOString();
  const transactItems = slotsToReserve.map((slot) => ({
    Update: {
      TableName: dynamoTableName,
      Key: { id: slot.id },
      UpdateExpression: [
        "SET clienteNombre = :clienteNombre",
        "clienteEmail = :clienteEmail",
        "clienteTelefono = :clienteTelefono",
        "servicio = :servicio",
        "#estado = :reservado",
        "updatedAt = :updatedAt",
      ].join(", "),
      ConditionExpression: "#estado = :disponible",
      ExpressionAttributeNames: {
        "#estado": "estado",
      },
      ExpressionAttributeValues: {
        ":clienteNombre": clienteNombre,
        ":clienteEmail": clienteEmail,
        ":clienteTelefono": clienteTelefono,
        ":servicio": servicio,
        ":reservado": "reservado",
        ":disponible": "disponible",
        ":updatedAt": new Date().toISOString(),
      },
    },
  }));

  try {
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: transactItems,
      })
    );
  } catch (error) {
    if (error.name === "TransactionCanceledException") {
      throw new HttpError(409, "Uno o más bloques ya no están disponibles");
    }
    throw error;
  }

  return getSlotById(buildSlotId(fecha, hora));
}

async function cancelReservation(id) {
  if (!id) {
    throw new HttpError(400, "id es obligatorio");
  }

  const current = await getSlotById(id);
  if (!current) {
    throw new HttpError(404, "La reserva no existe");
  }

  // Borrar completamente el slot para que esté disponible para nueva reserva
  await ddb.send(
    new DeleteCommand({
      TableName: dynamoTableName,
      Key: { id },
    }),
  );

  return { id, estado: "eliminado" };
}

async function listAgenda() {
  const result = await ddb.send(
    new ScanCommand({
      TableName: dynamoTableName,
    }),
  );

  return (result.Items || [])
    .map(normalizeReservation)
    .filter(item => item && item.fecha && item.hora && item.clienteNombre) // Solo items con datos reales de reserva
    .sort((a, b) => {
      const left = `${a.fecha}${a.hora}`;
      const right = `${b.fecha}${b.hora}`;
      return left.localeCompare(right);
    });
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
  return (result.Items || []).map((item) => ({
    id: item.id.replace(SERVICE_PREFIX, ""),
    nombre: item.nombre,
    descripcion: item.descripcion || "",
    duracion: item.duracion,
    precio: item.precio,
    activo: item.activo !== false,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  })).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

async function getServiceDuration(servicioNombre) {
  const services = await listServices();
  const service = services.find((s) => s.nombre === servicioNombre && s.activo);
  return service ? service.duracion : 60;
}

// getWeeklySchedules ya está definido arriba como getWeeklySchedules (plural)

async function listReservedAgenda() {
  const agenda = await listAgenda();
  return agenda.filter(
    (item) => item.estado === "reservado" || item.estado === "cancelada",
  );
}

module.exports = {
  buildSlotId,
  listAgenda,
  listAvailableSlots,
  createAvailabilitySlot,
  reserveSlot,
  cancelReservation,
  listReservedAgenda,
  listServices,
  getWeeklySchedules,
};
