const dotenv = require("dotenv");

dotenv.config();

module.exports = {
  port: Number(process.env.PORT || 3000),
  awsRegion: process.env.AWS_REGION || "us-east-1",
  awsEndpoint: process.env.AWS_ENDPOINT || "",
  awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
  awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
  dynamoTableName: process.env.DYNAMODB_TABLE || "agendapro-reservas",
  s3BucketName: process.env.S3_BUCKET_NAME || "agendapro-assets-dev",
  jwtSecret: process.env.JWT_SECRET || "agenda-pro-secret",
  professionalUsername: process.env.PROFESSIONAL_USERNAME || "profesional",
  professionalPassword: process.env.PROFESSIONAL_PASSWORD || "AgendaPro2026!",
  frontendOrigin: process.env.FRONTEND_ORIGIN || "*",
};
