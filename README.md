# Music to Video - Node.js Middleware

A complete Node.js middleware that converts audio files to AI-generated music videos. This is a port of an n8n workflow to pure Node.js/Express.

## 🎬 What It Does

1. **Receives** an audio file via HTTP POST
2. **Uploads** the audio to S3/Cloudflare R2
3. **Analyzes** the audio using Google Gemini (mood, duration, energy, themes)
4. **Plans** video scenes using Google Vertex AI
5. **Generates** video clips for each scene using FAL AI (Seedance)
6. **Merges** all clips with the original audio using Shotstack
7. **Returns** the final video URL

## 📋 Prerequisites

- Node.js 18+
- API keys for:
  - Cloudflare R2 or AWS S3
  - Google Gemini API
  - Google Cloud (Vertex AI) with service account
  - FAL AI
  - Shotstack

## 🚀 Installation

```bash
# Clone/copy the project
cd music-to-video-middleware

# Install dependencies
npm install

# Copy environment file and configure
cp .env.example .env
# Edit .env with your API keys

# Start the server
npm start

# Or for development with auto-reload
npm run dev
```

## 📡 API Usage

### Endpoint

```
POST /music-to-video
```

### Request

- **Content-Type**: `multipart/form-data`
- **Body**: Form data with `audio` field containing the audio file

### Example with cURL

```bash
curl -X POST http://localhost:3000/music-to-video \
  -F "audio=@/path/to/your/song.mp3"
```

### Example with JavaScript (fetch)

```javascript
const formData = new FormData();
formData.append('audio', audioFile);

const response = await fetch('http://localhost:3000/music-to-video', {
  method: 'POST',
  body: formData
});

const result = await response.json();
console.log(result.video_url);
```

### Example with Axios

```javascript
const FormData = require('form-data');
const fs = require('fs');
const axios = require('axios');

const form = new FormData();
form.append('audio', fs.createReadStream('./song.mp3'));

const response = await axios.post('http://localhost:3000/music-to-video', form, {
  headers: form.getHeaders(),
  timeout: 600000 // 10 minute timeout
});

console.log(response.data.video_url);
```

### Response

```json
{
  "status": "success",
  "video_url": "https://cdn.shotstack.io/au/stage/abc123/final.mp4",
  "clips_count": 4,
  "total_duration": 32,
  "processing_time_seconds": 245.67,
  "metadata": {
    "audio_url": "http://contents.chromastudio.ai/audio/20250106_143022/song.mp3",
    "scenes": [
      { "index": 0, "duration": 8, "mood": "energetic" },
      { "index": 1, "duration": 8, "mood": "building" },
      { "index": 2, "duration": 8, "mood": "climactic" },
      { "index": 3, "duration": 8, "mood": "resolution" }
    ]
  }
}
```

## 📁 Project Structure

```
music-to-video-middleware/
├── src/
│   ├── index.js              # Express app entry point
│   ├── config.js             # Configuration from env vars
│   ├── middleware/
│   │   └── musicToVideo.js   # Main orchestration middleware
│   ├── services/
│   │   ├── s3Service.js      # S3/R2 file upload
│   │   ├── geminiService.js  # Audio analysis with Gemini
│   │   ├── vertexService.js  # Scene planning with Vertex AI
│   │   ├── falService.js     # Video generation with FAL
│   │   └── shotstackService.js # Video merging with Shotstack
│   └── utils/
│       └── parsers.js        # Response parsing utilities
├── package.json
├── .env.example
└── README.md
```

## ⚙️ Configuration

All configuration is done via environment variables:

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port (default: 3000) | No |
| `S3_ACCESS_KEY_ID` | S3/R2 access key | Yes |
| `S3_SECRET_ACCESS_KEY` | S3/R2 secret key | Yes |
| `S3_ENDPOINT` | S3/R2 endpoint URL | Yes |
| `S3_BUCKET` | Bucket name | Yes |
| `S3_PUBLIC_URL` | Public URL for accessing files | Yes |
| `GEMINI_API_KEY` | Google Gemini API key | Yes |
| `VERTEX_PROJECT_ID` | Google Cloud project ID | Yes |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account JSON | Yes |
| `FAL_API_KEY` | FAL AI API key | Yes |
| `SHOTSTACK_API_KEY` | Shotstack API key | Yes |

## 🔧 Customization

### Video Settings

Edit `src/config.js` to customize:

```javascript
video: {
  aspectRatio: '16:9',    // or '9:16' for vertical
  resolution: '720p',      // or '1080p'
  outputFormat: 'mp4',
  outputResolution: 'hd',  // or 'sd', 'fhd'
  allowedDurations: [4, 5, 6, 7, 8, 9, 10, 11, 12]
}
```

### Scene Planning Prompts

Modify the prompts in `src/services/vertexService.js` to change how scenes are planned.

### Polling Intervals

Adjust timeouts in `src/config.js`:

```javascript
fal: {
  pollInterval: 10000,    // 10 seconds
  maxPollAttempts: 60     // Max 10 minutes
},
shotstack: {
  pollInterval: 10000,
  maxPollAttempts: 60
}
```

## 🐛 Troubleshooting

### "Duration not found in Gemini analysis"

The audio analysis didn't detect the duration. The middleware will use a default of 30 seconds. Ensure the audio file is accessible via the public URL.

### FAL timeout

If videos are complex, they may take longer. Increase `maxPollAttempts` in config.

### Shotstack render failed

Check that all video URLs from FAL are accessible. Shotstack needs to download them.

### S3 upload failed

Verify your R2/S3 credentials and that the bucket exists with proper permissions.

## 📝 Pipeline Flow

```
Audio Upload
     │
     ▼
┌─────────────┐
│  S3 Upload  │ ─────────────────────────────────┐
└─────────────┘                                  │
     │                                           │
     ▼                                           │
┌─────────────┐                                  │
│   Gemini    │  Analyze mood, duration,         │
│  Analysis   │  energy, themes                  │
└─────────────┘                                  │
     │                                           │
     ▼                                           │
┌─────────────┐                                  │
│  Vertex AI  │  Plan scenes with                │
│   Planner   │  video prompts                   │
└─────────────┘                                  │
     │                                           │
     ▼                                           │
┌─────────────┐     ┌─────────────┐              │
│   FAL AI    │ ──► │   FAL AI    │  Generate    │
│  Scene 1    │     │  Scene N    │  videos      │
└─────────────┘     └─────────────┘              │
     │                    │                      │
     └──────────┬─────────┘                      │
                │                                │
                ▼                                │
         ┌─────────────┐                         │
         │  Shotstack  │ ◄───────────────────────┘
         │   Merge     │  Combine videos + audio
         └─────────────┘
                │
                ▼
         Final Video URL
```

## 📄 License

MIT
