import * as Minio from "minio";

const BUCKET = process.env["MINIO_BUCKET"] ?? "apidome-media";

export const minioClient = new Minio.Client({
  endPoint: process.env["MINIO_ENDPOINT"] ?? "localhost",
  port: Number(process.env["MINIO_PORT"] ?? 9000),
  useSSL: process.env["MINIO_USE_SSL"] === "true",
  accessKey: process.env["MINIO_ACCESS_KEY"] ?? "",
  secretKey: process.env["MINIO_SECRET_KEY"] ?? "",
});

export async function initMinio(): Promise<void> {
  const exists = await minioClient.bucketExists(BUCKET);
  if (!exists) {
    await minioClient.makeBucket(BUCKET);
    // Публичный read-only доступ
    await minioClient.setBucketPolicy(
      BUCKET,
      JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { AWS: ["*"] },
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${BUCKET}/*`],
          },
        ],
      })
    );
    console.log(`✅ MinIO bucket "${BUCKET}" created`);
  } else {
    console.log(`✅ MinIO connected (bucket: ${BUCKET})`);
  }
}

export async function uploadFile(
  objectName: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  await minioClient.putObject(BUCKET, objectName, buffer, buffer.length, {
    "Content-Type": contentType,
  });
  // Публичный URL — через который браузер может скачать файл
  const publicUrl = process.env["MINIO_PUBLIC_URL"];
  if (publicUrl) {
    return `${publicUrl}/${BUCKET}/${objectName}`;
  }
  // Fallback: localhost:9000
  const port = process.env["MINIO_PORT"] ?? "9000";
  const useSSL = process.env["MINIO_USE_SSL"] === "true";
  const protocol = useSSL ? "https" : "http";
  return `${protocol}://localhost:${port}/${BUCKET}/${objectName}`;
}

export async function deleteFile(objectName: string): Promise<void> {
  await minioClient.removeObject(BUCKET, objectName);
}
