/**
 * Music to Video Middleware - Main Orchestrator
 * Handles the complete workflow from audio upload to final video
 */

const S3Service = require('../services/s3Service');
const GeminiService = require('../services/geminiService');
const VertexService = require('../services/vertexService');
const FalService = require('../services/falService');
const ShotstackService = require('../services/shotstackService');
const { parseGeminiAnalysis, splitToScenes } = require('../utils/parsers');
const config = require('../config');

/**
 * Main middleware function
 */
async function musicToVideoMiddleware(req, res) {
  const startTime = Date.now();
  
  try {
    // Validate file upload
    if (!req.file) {
      return res.status(400).json({
        status: 'error',
        message: 'No audio file provided. Please upload an audio file with field name "audio".'
      });
    }

    console.log(`\n${'='.repeat(60)}`);
    console.log(`🎵 Starting Music to Video Pipeline`);
    console.log(`📁 File: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(2)} MB)`);
    console.log(`${'='.repeat(60)}\n`);

    // Step 1: Generate timestamp and paths
    const timestamp = generateTimestamp();
    const fileName = req.file.originalname;
    const r2Key = `audio/${timestamp}/${fileName}`;
    const audioUrl = `${config.s3.publicUrl}/audio/${timestamp}/${fileName}`;

    console.log(`📍 Step 1: Generated paths`);
    console.log(`   R2 Key: ${r2Key}`);
    console.log(`   Audio URL: ${audioUrl}\n`);

    // Step 2: Upload audio to S3/R2
    console.log(`📤 Step 2: Uploading audio to S3/R2...`);
    const s3Service = new S3Service();
    await s3Service.upload(r2Key, req.file.buffer, req.file.mimetype);
    console.log(`   ✅ Audio uploaded successfully\n`);

    // Step 3: Analyze audio with Gemini
    console.log(`🔍 Step 3: Analyzing audio with Gemini...`);
    const geminiService = new GeminiService();
    const geminiResponse = await geminiService.analyzeAudio(audioUrl);
    console.log(`   ✅ Audio analysis complete\n`);

    // Step 4: Parse duration and analysis
    console.log(`📊 Step 4: Parsing analysis results...`);
    const parsedAnalysis = parseGeminiAnalysis(geminiResponse);
    
    if (!parsedAnalysis.duration_sec) {
      console.warn(`   ⚠️ Warning: Duration not found in analysis, defaulting to 30 seconds`);
      parsedAnalysis.duration_sec = 30;
    }
    
    console.log(`   Duration: ${parsedAnalysis.duration_sec} seconds`);
    console.log(`   Analysis: ${JSON.stringify(parsedAnalysis.audio_analysis, null, 2).slice(0, 200)}...\n`);

    // Step 5: Generate scene plan with Vertex AI
    console.log(`🎬 Step 5: Planning video scenes with AI...`);
    const vertexService = new VertexService();
    const scenePlan = await vertexService.planScenes(parsedAnalysis);
    console.log(`   ✅ Scene planning complete\n`);

    // Step 6: Split and validate scenes
    console.log(`✂️ Step 6: Processing scene data...`);
    const scenes = splitToScenes(scenePlan, {
      audioUrl,
      timestamp,
      totalDuration: parsedAnalysis.duration_sec
    });
    console.log(`   Created ${scenes.length} scenes\n`);

    // Step 7: Generate videos for each scene using FAL
    console.log(`🎥 Step 7: Generating videos for ${scenes.length} scenes...`);
    const falService = new FalService();
    const videoResults = await falService.generateVideos(scenes);
    console.log(`   ✅ All videos generated\n`);

    // Step 8: Prepare merge data
    console.log(`📦 Step 8: Preparing video merge...`);
    const validVideos = videoResults.filter(v => v.video_url);
    
    if (validVideos.length === 0) {
      throw new Error('No valid video URLs generated');
    }

    const mergeData = {
      video_urls: validVideos.map(v => v.video_url),
      durations: validVideos.map(v => v.duration),
      audio_url: audioUrl,
      count: validVideos.length,
      total_video_duration: validVideos.reduce((sum, v) => sum + v.duration, 0)
    };
    console.log(`   Videos to merge: ${mergeData.count}`);
    console.log(`   Total duration: ${mergeData.total_video_duration}s\n`);

    // Step 9: Merge videos with Shotstack
    console.log(`🎞️ Step 9: Merging videos with Shotstack...`);
    const shotstackService = new ShotstackService();
    const finalVideoUrl = await shotstackService.mergeVideos(mergeData);
    console.log(`   ✅ Video merge complete\n`);

    // Calculate processing time
    const processingTime = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log(`${'='.repeat(60)}`);
    console.log(`✅ Pipeline Complete!`);
    console.log(`⏱️ Total processing time: ${processingTime}s`);
    console.log(`🎬 Final video: ${finalVideoUrl}`);
    console.log(`${'='.repeat(60)}\n`);

    // Return success response
    return res.json({
      status: 'success',
      video_url: finalVideoUrl,
      clips_count: mergeData.count,
      total_duration: mergeData.total_video_duration,
      processing_time_seconds: parseFloat(processingTime),
      metadata: {
        audio_url: audioUrl,
        scenes: scenes.map(s => ({
          index: s.scene_index,
          duration: s.duration,
          mood: s.mood
        }))
      }
    });

  } catch (error) {
    console.error(`\n❌ Pipeline Error: ${error.message}`);
    console.error(error.stack);
    
    return res.status(500).json({
      status: 'error',
      message: error.message,
      processing_time_seconds: ((Date.now() - startTime) / 1000).toFixed(2)
    });
  }
}

/**
 * Generate timestamp in format YYYYMMDD_HHmmss
 */
function generateTimestamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `${year}${month}${day}_${hours}${minutes}${seconds}`;
}

module.exports = { musicToVideoMiddleware };
