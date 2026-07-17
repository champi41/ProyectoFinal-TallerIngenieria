const { PutObjectCommand } = require("@aws-sdk/client-s3");
const { GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const crypto = require("crypto");
const HttpError = require("../utils/httpError");
const { s3, s3BucketName } = require("../config/aws");

function sanitizeFilename(filename) {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "-");
}

async function uploadProfileAsset(file) {
  if (!file) {
    throw new HttpError(400, "Debes enviar un archivo");
  }

  if (!file.mimetype.startsWith("image/")) {
    throw new HttpError(400, "Sólo se permiten imágenes");
  }

  const extension = file.originalname.includes(".")
    ? file.originalname.split(".").pop()
    : "png";
  const key = `profile-assets/${crypto.randomUUID()}-${sanitizeFilename(file.originalname || "asset")}.${extension}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: s3BucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    }),
  );

  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: s3BucketName,
      Key: key,
    }),
    { expiresIn: 60 },
  );

  return {
    key,
    url,
  };
}

module.exports = { uploadProfileAsset };
