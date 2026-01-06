# Music to Video - Node.js Middleware

A complete Node.js middleware that converts audio files to AI-generated music videos. This is a port of an n8n workflow to pure Node.js/Express.

## 🎬 What It Does

1. **Receives** an audio file via HTTP POST
2. **Uploads** the audio to S3/Cloudflare R2
3. **Analyzes** the audio using Google Gemini (mood, duration, energy, themes)
4. **Plans** video scenes using Google Vertex AI
5. **Generates** video clips for each scene using FAL AI (Seedance)
6. **Merges** all clips with the original audio using **Local FFmpeg Processing**
7. **Returns** the final video URL (uploaded to S3)

## 📋 Prerequisites

- Node.js 18+
- **FFmpeg** (Handled automatically via `ffmpeg-static` and `fluent-ffmpeg` deps, no manual install needed)
- API keys for:
  - Cloudflare R2 or AWS S3
  - Google Gemini API
  - Google Cloud (Vertex AI) with service account
  - FAL AI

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

### Response

```json
{
  "status": "success",
  "video_url": "https://pub-your-r2-url.r2.dev/output/local-render-173616.mp4",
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
│   │   └── localVideoService.js # Local FFmpeg Video Merging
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

*Note: `SHOTSTACK_API_KEY` is no longer required.*

## 🔧 Customization

### Local Processing
The video merging is done locally on the server using FFmpeg.
- **Temp Files**: Videos are downloaded to `os.tmpdir()/music-to-video-middleware`.
- **Cleanup**: Temporary files are deleted after the specific job is finished.

### Video Settings
Edit `src/config.js` to customize resolution and formats.

## 🐛 Troubleshooting

### "FAL timeout"
If videos are complex, they may take longer. Increase `maxPollAttempts` in config.

### "FFmpeg error"
Check the server logs. Ensure the server has enough disk space for temporary file downloads and merging.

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
         │ Local FFmpeg│ ◄───────────────────────┘
         │   Merge     │  Combine videos + audio
         └─────────────┘  (on Server)
                │
                ▼
         Final Video URL (S3)
```

## 📄 License

MIT
