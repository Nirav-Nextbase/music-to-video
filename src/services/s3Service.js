/**
 * S3 Service - Handles file uploads to S3/Cloudflare R2
 */

const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const config = require('../config');

class S3Service {
  constructor() {
    this.client = new S3Client({
      region: config.s3.region,
      endpoint: config.s3.endpoint,
      credentials: {
        accessKeyId: config.s3.accessKeyId,
        secretAccessKey: config.s3.secretAccessKey
      },
      forcePathStyle: true // Required for R2
    });
    this.bucket = config.s3.bucket;
  }

  /**
   * Upload file to S3/R2
   * @param {string} key - The object key (path)
   * @param {Buffer} body - The file buffer
   * @param {string} contentType - MIME type
   * @returns {Promise<object>} - Upload result
   */
  async upload(key, body, contentType) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: body,
      ContentType: contentType
    });

    try {
      const result = await this.client.send(command);
      console.log(`   📁 Uploaded to: ${this.bucket}/${key}`);
      return result;
    } catch (error) {
      console.error(`   ❌ S3 Upload Error:`, error.message);
      throw new Error(`Failed to upload file to S3: ${error.message}`);
    }
  }

  /**
   * Get public URL for an object
   * @param {string} key - The object key
   * @returns {string} - Public URL
   */
  getPublicUrl(key) {
    return `${config.s3.publicUrl}/${key}`;
  }
}

module.exports = S3Service;
