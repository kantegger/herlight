import { Client as MinioClient } from 'minio';
import type { StorageProvider, UploadParams, UploadResult } from '../interfaces/storage.js';
import { env } from '../../config/index.js';

/**
 * MinIO Storage Provider — S3-compatible local object storage.
 * Works as both development default and can point to production MinIO clusters.
 */
export class MinioStorageProvider implements StorageProvider {
  private client: MinioClient;
  private bucket: string;

  constructor() {
    this.client = new MinioClient({
      endPoint: env.MINIO_ENDPOINT,
      port: env.MINIO_PORT,
      useSSL: env.MINIO_USE_SSL as unknown as boolean,
      accessKey: env.MINIO_ACCESS_KEY,
      secretKey: env.MINIO_SECRET_KEY,
    });
    this.bucket = env.MINIO_BUCKET;
  }

  async ensureBucket(): Promise<void> {
    const exists = await this.client.bucketExists(this.bucket);
    if (!exists) {
      await this.client.makeBucket(this.bucket);
    }
  }

  async upload(params: UploadParams): Promise<UploadResult> {
    await this.ensureBucket();
    const result = await this.client.putObject(
      this.bucket,
      params.key,
      params.body,
      params.body.length,
      { 'Content-Type': params.contentType, ...params.metadata },
    );
    return {
      key: params.key,
      size: params.body.length,
      etag: result.etag,
    };
  }

  async getSignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    return this.client.presignedGetObject(this.bucket, key, expiresInSeconds);
  }

  async delete(key: string): Promise<void> {
    await this.client.removeObject(this.bucket, key);
  }

  async uploadStream(key: string, stream: import('stream').Readable, contentType: string): Promise<UploadResult> {
    await this.ensureBucket();
    const result = await this.client.putObject(this.bucket, key, stream, undefined, {
      'Content-Type': contentType,
    });
    return {
      key,
      size: 0, // Size unknown for streams until complete
      etag: result.etag,
    };
  }
}
