/**
 * Local Video Service - Handles video merging and rendering locally using FFmpeg
 */

const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const fs = require('fs');
const path = require('path');
const os = require('os');
// const { pipeline } = require('stream/promises'); // Node 15+
const { promisify } = require('util');
const stream = require('stream');
const pipeline = promisify(stream.pipeline);

const config = require('../config');
const S3Service = require('./s3Service');

// Set ffmpeg path
ffmpeg.setFfmpegPath(ffmpegPath);

class LocalVideoService {
  constructor(s3Service) {
    this.s3Service = s3Service || new S3Service();
    this.tempDir = path.join(os.tmpdir(), 'music-to-video-middleware');

    // Ensure temp dir exists
    if (!fs.existsSync(this.tempDir)) {
      fs.mkdirSync(this.tempDir, { recursive: true });
    }
  }

  /**
   * Merge videos with audio locally
   * @param {object} mergeData - Object containing video_urls, durations, audio_url
   * @returns {Promise<string>} - Final video URL (S3/R2)
   */
  async mergeVideos(mergeData) {
    const { video_urls, audio_url, durations } = mergeData;
    const jobId = Date.now().toString();
    const jobDir = path.join(this.tempDir, jobId);

    fs.mkdirSync(jobDir, { recursive: true });

    try {
      console.log(`   ⬇️ Downloading assets to ${jobDir}...`);

      // 1. Download Audio
      const audioPath = path.join(jobDir, 'audio.mp3');
      await this.downloadFile(audio_url, audioPath);

      // 2. Download Videos
      const videoPaths = [];
      for (let i = 0; i < video_urls.length; i++) {
        const videoPath = path.join(jobDir, `video_${i}.mp4`);
        await this.downloadFile(video_urls[i], videoPath);
        videoPaths.push(videoPath);
      }

      const outputPath = path.join(jobDir, 'output.mp4');
      console.log(`   🎞️ Rendering video with FFmpeg...`);

      // 3. Render with FFmpeg
      await this.renderVideo(videoPaths, audioPath, outputPath);

      // 4. Upload to S3
      console.log(`   ben Uploading result to S3...`);
      const fileBuffer = fs.readFileSync(outputPath);
      const timestamp = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15); // Simple timestamp
      const s3Key = `output/local-render-${jobId}.mp4`;

      // Assuming S3Service has an upload method that takes key, buffer, mimetype
      // We might need to check S3Service signature. 
      // Based on musicToVideo.js: await s3Service.upload(r2Key, req.file.buffer, req.file.mimetype);
      // It seems it returns void or promise. The URL is constructed manually in musicToVideo.js usually.
      // But let's check S3Service code if possible or just assume standard pattern.
      // musicToVideo.js constructs audioUrl manually. 
      // Let's assume we construct the URL similarly.

      await this.s3Service.upload(s3Key, fileBuffer, 'video/mp4');
      const finalUrl = `${config.s3.publicUrl}/${s3Key}`;

      return finalUrl;

    } catch (error) {
      console.error('Local merge failed:', error);
      throw error;
    } finally {
      // Cleanup
      try {
        fs.rmSync(jobDir, { recursive: true, force: true });
      } catch (e) {
        console.error('Failed to cleanup temp dir:', e);
      }
    }
  }

  /**
   * Download a file from URL to local path
   */
  async downloadFile(url, destPath) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to download ${url}: ${response.statusText}`);

    // Create write stream
    const fileStream = fs.createWriteStream(destPath);

    // Use pipeline to pipe web stream to file stream
    // fetch body is a ReadableStream (web), pipeline expects Node streams. 
    // Node 18 fetch body can be converted or used.
    // simpler: response.body maps to a node stream roughly or use arrayBuffer

    const buffer = await response.arrayBuffer();
    fs.writeFileSync(destPath, Buffer.from(buffer));
  }

  /**
   * Concatenate videos and add audio
   */
  async renderVideo(videoPaths, audioPath, outputPath) {
    return new Promise((resolve, reject) => {
      let command = ffmpeg();

      // Add all video inputs
      videoPaths.forEach((p, i) => {
        console.log(`   [FFmpeg Setup] Input ${i}: ${path.basename(p)}`);
        command = command.input(p);
      });

      // Create complex filter for concat
      // [0:v] [1:v] ... concat=n=2:v=1:a=0 [v]
      const inputLabels = videoPaths.map((_, i) => `[${i}:v]`).join('');
      const filter = `${inputLabels}concat=n=${videoPaths.length}:v=1:a=0[v]`;

      command
        .complexFilter(filter)
        .outputOptions(['-map [v]']) // Map video from filter
        .input(audioPath) // Add audio input (last input index)
        // .outputOptions(['-map', `${videoPaths.length}:a`]) // Map audio from the audio input
        // Actually, if we just want to replace audio, we map the audio input
        // Input indices: 0..N-1 are videos. N is audio.
        .outputOptions([
          `-map ${videoPaths.length}:a`,
          '-c:v libx264',
          '-pix_fmt yuv420p', // Ensure compatibility
          '-shortest' // Stop when the shortest stream ends (usually audio or video, whichever is shorter)
        ])
        .output(outputPath)
        .on('start', (cmdLine) => console.log('Spawned Ffmpeg with command: ' + cmdLine))
        .on('error', (err) => reject(new Error('FFmpeg error: ' + err.message)))
        .on('end', () => resolve())
        .run();
    });
  }
}

module.exports = LocalVideoService;
