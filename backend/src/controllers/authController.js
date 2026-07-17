const { login } = require("../services/authService");

function handleLogin(req, res, next) {
  try {
    const { username, password } = req.body;
    const result = login(username, password);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = { handleLogin };
