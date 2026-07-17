const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient } = require("@aws-sdk/lib-dynamodb");
const { S3Client } = require("@aws-sdk/client-s3");
const {
  awsRegion,
  awsEndpoint,
  awsAccessKeyId,
  awsSecretAccessKey,
  dynamoTableName,
  s3BucketName,
} = require("./env");

const sharedClientConfig = {
  region: awsRegion,
};

if (awsEndpoint) {
  sharedClientConfig.endpoint = awsEndpoint;
  sharedClientConfig.credentials = {
    accessKeyId: awsAccessKeyId,
    secretAccessKey: awsSecretAccessKey,
  };
}

const ddbClient = new DynamoDBClient(sharedClientConfig);
const ddb = DynamoDBDocumentClient.from(ddbClient);
const s3 = new S3Client(sharedClientConfig);

module.exports = {
  ddb,
  s3,
  dynamoTableName,
  s3BucketName,
};
