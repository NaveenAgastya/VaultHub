import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommandInput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const region = (process.env.AWS_REGION || "ap-south-1").trim();
const accessKeyId = (process.env.AWS_ACCESS_KEY || process.env.AWS_ACCESS_KEY_ID || "").trim();
const secretAccessKey = (process.env.AWS_SECRET_KEY || process.env.AWS_SECRET_ACCESS_KEY || "").trim();
export const BUCKET_NAME = (process.env.AWS_S3_BUCKET_NAME || "").trim();

export const s3Client = new S3Client({
  region,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const MULTIPART_CONTENT_TYPE = "application/octet-stream";

export async function generateUploadUrl(storedName: string): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: storedName,
  });

  return getSignedUrl(s3Client, command, { expiresIn: 300 });
}

export async function generateDownloadUrl(
  storedName: string,
  originalFileName?: string
): Promise<string> {
  const commandParams: GetObjectCommandInput = {
    Bucket: BUCKET_NAME,
    Key: storedName,
  };

  // If original filename provided, set Content-Disposition
  if (originalFileName) {
    const encoded = encodeURIComponent(originalFileName)
      .replace(/['()]/g, escape)
      .replace(/\*/g, "%2A");
    commandParams.ResponseContentDisposition = `attachment; filename="${encoded}"`;
  }

  const command = new GetObjectCommand(commandParams);

  try {
    const signedUrl = await getSignedUrl(s3Client, command, {
      expiresIn: 300, // 5 minutes
    });
    return signedUrl;
  } catch (err) {
    console.error("[generateDownloadUrl] ERROR: getSignedUrl failed", err);
    throw err;
  }
}

export async function startMultipartUpload(storedName: string): Promise<string> {
  const command = new CreateMultipartUploadCommand({
    Bucket: BUCKET_NAME,
    Key: storedName,
    ContentType: MULTIPART_CONTENT_TYPE,
  });

  const result = await s3Client.send(command);
  if (!result.UploadId) {
    throw new Error("S3 did not return a multipart upload ID");
  }
  return result.UploadId;
}

export async function generatePartUploadUrl(
  storedName: string,
  uploadId: string,
  partNumber: number,
): Promise<string> {
  const command = new UploadPartCommand({
    Bucket: BUCKET_NAME,
    Key: storedName,
    UploadId: uploadId,
    PartNumber: partNumber,
  });

  return getSignedUrl(s3Client, command, { expiresIn: 300 });
}

export async function completeMultipartUpload(
  storedName: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[],
): Promise<void> {
  const command = new CompleteMultipartUploadCommand({
    Bucket: BUCKET_NAME,
    Key: storedName,
    UploadId: uploadId,
    MultipartUpload: {
      Parts: parts
        .slice()
        .sort((a, b) => a.PartNumber - b.PartNumber),
    },
  });

  await s3Client.send(command);
}

export async function abortMultipartUpload(
  storedName: string,
  uploadId: string,
): Promise<void> {
  const command = new AbortMultipartUploadCommand({
    Bucket: BUCKET_NAME,
    Key: storedName,
    UploadId: uploadId,
  });

  await s3Client.send(command);
}

/**
 * Deletes an object from the S3 bucket safely.
 * Returns true if deleted or if object was already absent.
 */
export async function deleteFileFromS3(storedName: string): Promise<boolean> {
  if (!storedName || typeof storedName !== "string" || storedName.trim() === "") {
    return false;
  }

  try {
    const command = new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: storedName.trim(),
    });

    await s3Client.send(command);
    console.log(`[S3Service] Successfully deleted file from S3: ${storedName}`);
    return true;
  } catch (error: any) {
    if (error?.name === "NotFound" || error?.name === "NoSuchKey") {
      console.warn(`[S3Service] File ${storedName} was already removed from S3.`);
      return true;
    }
    console.error(`[S3Service] Failed to delete file ${storedName} from S3:`, error?.message || error);
    return false;
  }
}
