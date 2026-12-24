
import 'server-only';
import { report } from './observability/report';

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';

const BUCKET = 'paintings';

let client: S3Client | undefined;

function getStorageClient(): S3Client {
  if (client) {
    return client;
  }

  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

  if (!endpoint || !region || !accessKeyId || !secretAccessKey) {
    throw new Error('Neon Object Storage is not configured.');
  }

  client = new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return client;
}

export async function uploadPaintingPhoto(
  path: string,
  bytes: Buffer
): Promise<void> {
  await getStorageClient().send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: path,
      Body: bytes,
      ContentType: 'image/webp',
    })
  );
}

export async function getPaintingPhoto(path: string) {
  try {
    return await getStorageClient().send(
      new GetObjectCommand({
        Bucket: BUCKET,
        Key: path,
      })
    );
  } catch (error) {
    report('storage.read_failed', error);
    throw error;
  }
}

export async function deletePaintingPhoto(
  path: string
): Promise<void> {
  await getStorageClient().send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: path,
    })
  );
}
