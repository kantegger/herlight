/**
 * Storage Provider Interface
 *
 * S3-compatible object storage abstraction.
 * Default: MinIO (local). Production: AWS S3, Aliyun OSS, etc.
 */
export interface StorageProvider {
  /** Upload a file and return its key */
  upload(params: UploadParams): Promise<UploadResult>;

  /** Get a pre-signed URL for downloading (time-limited) */
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;

  /** Delete a file by key */
  delete(key: string): Promise<void>;

  /** Upload a stream (for audio recording chunks) */
  uploadStream(key: string, stream: import('stream').Readable, contentType: string): Promise<UploadResult>;
}

export interface UploadParams {
  key: string;
  body: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}

export interface UploadResult {
  key: string;
  size: number;
  etag?: string;
}
