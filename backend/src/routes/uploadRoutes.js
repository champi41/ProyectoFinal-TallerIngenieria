const express = require("express");
const multer = require("multer");
const { requireProfessional } = require("../middleware/authMiddleware");
const { handleUploadProfileAsset } = require("../controllers/uploadController");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.post(
  "/profile",
  requireProfessional,
  upload.single("file"),
  handleUploadProfileAsset,
);

module.exports = router;
