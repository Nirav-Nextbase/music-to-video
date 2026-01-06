/**
 * Music to Video - Node.js Middleware
 * Converts audio files to AI-generated music videos
 */

const express = require('express');
const multer = require('multer');
const { musicToVideoMiddleware } = require('./middleware/musicToVideo');
const config = require('./config');

const app = express();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['audio/mpeg', 'audio/wav', 'audio/mp3', 'audio/ogg', 'audio/flac', 'audio/m4a'];
    if (allowedMimes.includes(file.mimetype) || file.originalname.match(/\.(mp3|wav|ogg|flac|m4a)$/i)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only audio files are allowed.'));
    }
  }
});

// Middleware
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Main endpoint - Music to Video
app.post('/music-to-video', upload.single('audio'), musicToVideoMiddleware);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    status: 'error',
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Start server
const PORT = config.port || 3000;
app.listen(PORT, () => {
  console.log(`🎵 Music to Video API running on port ${PORT}`);
  console.log(`📍 Endpoint: POST /music-to-video`);
});

module.exports = app;
