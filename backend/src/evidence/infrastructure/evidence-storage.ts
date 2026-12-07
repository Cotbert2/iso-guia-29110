import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { EvidenceStorage } from '../application/evidence';

export function createEvidenceStorage(): EvidenceStorage {
  const bucket = process.env.EVIDENCE_BUCKET;
  if (bucket) {
    const s3 = new S3Client({});
    return {
      async put(key, content, mime) {
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: content,
            ContentType: mime,
          }),
        );
      },
      async get(key) {
        const result = await s3.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
        );
        if (!result.Body) throw new Error('Archivo ausente');
        return Buffer.from(await result.Body.transformToByteArray());
      },
      async remove(key) {
        await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      },
    };
  }

  const directory = resolve(
    process.env.EVIDENCE_DIRECTORY ?? '.local-evidence',
  );
  return {
    async put(key, content) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(join(directory, key), content, {
        flag: 'wx',
        mode: 0o600,
      });
    },
    get: (key) => readFile(join(directory, key)),
    remove: (key) => unlink(join(directory, key)),
  };
}
