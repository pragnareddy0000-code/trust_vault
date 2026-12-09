import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getBucketName, getS3Client } from "./s3";

export function generateObjectKey(): string {
  return `docs/${crypto.randomUUID()}`;
}

export async function putDocumentObject(params: {
  objectKey: string;
  body: Buffer;
  contentType: string;
}): Promise<void> {
  const s3 = getS3Client();
  await s3.send(
    new PutObjectCommand({
      Bucket: getBucketName(),
      Key: params.objectKey,
      Body: params.body,
      ContentType: params.contentType,
    })
  );
}

export async function getDocumentObjectStream(objectKey: string): Promise<{
  stream: ReadableStream<Uint8Array>;
  contentLength?: number;
}> {
  const s3 = getS3Client();
  const response = await s3.send(
    new GetObjectCommand({
      Bucket: getBucketName(),
      Key: objectKey,
    })
  );

  if (!response.Body) {
    throw new Error("Object storage returned an empty body");
  }

  const webStream = response.Body.transformToWebStream();
  return {
    stream: webStream,
    contentLength: response.ContentLength,
  };
}

export async function deleteDocumentObject(objectKey: string): Promise<void> {
  const s3 = getS3Client();
  await s3.send(
    new DeleteObjectCommand({
      Bucket: getBucketName(),
      Key: objectKey,
    })
  );
}

