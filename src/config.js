/**
 * Configuration - Load from environment variables
 */

require('dotenv').config();

module.exports = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  // S3/R2 Configuration (Cloudflare R2 uses S3 API)
  s3: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    endpoint: process.env.S3_ENDPOINT, // e.g., https://<account_id>.r2.cloudflarestorage.com
    bucket: process.env.S3_BUCKET || 'chromastudio',
    region: process.env.S3_REGION || 'auto',
    publicUrl: process.env.S3_PUBLIC_URL || 'http://contents.chromastudio.ai'
  },

  // Google Gemini API
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  },

  // Google Vertex AI
  vertex: {
    projectId: process.env.VERTEX_PROJECT_ID || 'vertical-setup-482408-k1',
    location: process.env.VERTEX_LOCATION || 'us-central1',
    model: process.env.VERTEX_MODEL || 'gemini-2.0-flash',
    credentials: process.env.GOOGLE_APPLICATION_CREDENTIALS // Path to service account JSON
  },

  // FAL AI
  fal: {
    apiKey: process.env.FAL_API_KEY,
    textToVideoEndpoint: 'https://queue.fal.run/fal-ai/bytedance/seedance/v1.5/pro/text-to-video',
    pollInterval: 10000, // 10 seconds
    maxPollAttempts: 60  // 10 minutes max
  },

  // Shotstack
  shotstack: {
    apiKey: process.env.SHOTSTACK_API_KEY,
    apiUrl: process.env.SHOTSTACK_API_URL || 'https://api.shotstack.io/edit/stage',
    pollInterval: 10000, // 10 seconds
    maxPollAttempts: 60  // 10 minutes max
  },

  // Video settings
  video: {
    aspectRatio: '16:9',
    resolution: '720p',
    outputFormat: 'mp4',
    outputResolution: 'hd',
    allowedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12] // Allowed scene durations in seconds
  }
};
