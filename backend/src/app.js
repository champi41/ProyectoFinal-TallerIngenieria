const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const availabilityRoutes = require("./routes/availabilityRoutes");
const reservationRoutes = require("./routes/reservationRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
const { frontendOrigin } = require("./config/env");

const app = express();

app.use(cors({ origin: frontendOrigin === "*" ? true : frontendOrigin }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "agendapro-backend" });
});

app.use(["/api/auth", "/auth"], authRoutes);
app.use(["/api/availability", "/availability"], availabilityRoutes);
app.use(["/api/reservations", "/reservations"], reservationRoutes);
app.use(["/api/uploads", "/uploads"], uploadRoutes);
app.use(["/api/services", "/services"], serviceRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
