const jwt = require("jsonwebtoken");
const HttpError = require("../utils/httpError");
const {
  jwtSecret,
  professionalUsername,
  professionalPassword,
} = require("../config/env");

function login(username, password) {
  if (username !== professionalUsername || password !== professionalPassword) {
    throw new HttpError(401, "Credenciales inválidas");
  }

  const token = jwt.sign(
    {
      role: "professional",
      username,
    },
    jwtSecret,
    { expiresIn: "8h" },
  );

  return {
    token,
    professional: {
      username,
    },
  };
}

module.exports = { login };
