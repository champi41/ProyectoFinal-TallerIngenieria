const express = require("express");
const path = require("path");
const reservasRouter = require("./routes/reservas");

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Rutas API
app.use("/api/reservas", reservasRouter);

// Health check para CloudWatch / ALB
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AgendaPro corriendo en http://0.0.0.0:${PORT}`);
});
