const { uploadProfileAsset } = require("../services/uploadService");

async function handleUploadProfileAsset(req, res, next) {
  try {
    const result = await uploadProfileAsset(req.file);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = { handleUploadProfileAsset };
