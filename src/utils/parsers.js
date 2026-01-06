/**
 * Parser Utilities - Process AI responses and scene data
 */

const config = require('../config');

/**
 * Parse Gemini audio analysis response
 * @param {object} geminiResponse - Raw Gemini response
 * @returns {object} - Parsed analysis with duration
 */
function parseGeminiAnalysis(geminiResponse) {
  let mergedAnalysis = {};
  let duration = 0;

  // All possible duration field names
  const DURATION_KEYS = [
    'duration',
    'duration_seconds',
    'duration_sec',
    'total_duration',
    'length',
    'length_seconds',
    'audio_duration'
  ];

  let textContent = '';

  // Extract text from response
  if (geminiResponse?.content?.parts) {
    for (const part of geminiResponse.content.parts) {
      if (part.text) textContent += part.text;
    }
  } else if (geminiResponse?.text) {
    textContent = geminiResponse.text;
  }

  if (!textContent) {
    console.warn('   ⚠️ No text content in Gemini response');
    return { duration_sec: null, duration_found: false, audio_analysis: {} };
  }

  // Clean markdown code blocks if present
  textContent = textContent
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // Find JSON start
  const jsonStart = textContent.search(/[\[{]/);
  if (jsonStart === -1) {
    console.warn('   ⚠️ No JSON found in Gemini response');
    return { duration_sec: null, duration_found: false, audio_analysis: {} };
  }

  textContent = textContent.substring(jsonStart);

  try {
    const parsed = JSON.parse(textContent);

    // Handle array or object
    const blocks = Array.isArray(parsed) ? parsed : [parsed];

    for (const block of blocks) {
      if (typeof block !== 'object' || block === null) continue;

      mergedAnalysis = { ...mergedAnalysis, ...block };

      // Find duration - check all possible keys
      if (!duration) {
        for (const key of DURATION_KEYS) {
          if (typeof block[key] === 'number' && block[key] > 0) {
            duration = block[key];
            break;
          }
        }
      }
    }
  } catch (e) {
    // JSON parse failed, try to fix common issues
    try {
      const fixedJson = textContent
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/'/g, '"');

      const parsed = JSON.parse(fixedJson);
      const blocks = Array.isArray(parsed) ? parsed : [parsed];

      for (const block of blocks) {
        if (typeof block !== 'object' || block === null) continue;
        mergedAnalysis = { ...mergedAnalysis, ...block };

        if (!duration) {
          for (const key of DURATION_KEYS) {
            if (typeof block[key] === 'number' && block[key] > 0) {
              duration = block[key];
              break;
            }
          }
        }
      }
    } catch (e2) {
      console.warn('   ⚠️ Failed to parse Gemini response JSON');
    }
  }

  // Build output
  const durationSec = duration > 0 ? Math.ceil(duration) : null;

  return {
    duration_sec: durationSec,
    duration_found: duration > 0,
    audio_analysis: {
      ...mergedAnalysis,
      duration_seconds: duration || null
    },
    ...(durationSec === null && { warning: 'Duration not found in Gemini analysis' })
  };
}

/**
 * Clean and parse JSON from AI response
 * @param {any} value - Value to clean
 * @returns {any} - Cleaned value or parsed JSON
 */
function cleanJson(value) {
  if (typeof value === 'string') {
    const cleaned = value
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();
    
    try {
      return JSON.parse(cleaned);
    } catch {
      // Try to extract JSON array
      const match = cleaned.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch {}
      }
      return value;
    }
  }
  return value;
}

/**
 * Split AI scene plan into individual scene objects
 * @param {object} scenePlan - Raw AI scene plan response
 * @param {object} baseData - Base data (audio_url, timestamp, totalDuration)
 * @returns {Array} - Array of validated scene objects
 */
function splitToScenes(scenePlan, baseData) {
  const allowedDurations = config.video.allowedDurations;
  const results = [];

  let data = scenePlan;

  // Handle wrapped responses
  if (typeof data === 'object' && !Array.isArray(data)) {
    const keys = ['output', 'text', 'content', 'result', 'data'];
    for (const k of keys) {
      if (data[k]) {
        data = cleanJson(data[k]);
        break;
      }
    }
    
    // Check for single key object
    if (typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length === 1) {
      data = cleanJson(data[Object.keys(data)[0]]);
    }
  }
  
  data = cleanJson(data);

  if (!Array.isArray(data)) {
    console.warn('   ⚠️ Scene plan is not an array, creating default scene');
    // Create a single scene for the full duration
    return [{
      scene_index: 0,
      start_time: 0,
      end_time: baseData.totalDuration,
      duration: baseData.totalDuration,
      mood: 'dynamic',
      energy_level: 5,
      video_prompt: 'Cinematic aerial shot of a vibrant cityscape at dusk, camera slowly panning across glowing buildings with warm ambient lighting',
      audio_url: baseData.audioUrl,
      upload_ts: baseData.timestamp,
      total_duration: baseData.totalDuration
    }];
  }

  let currentTime = 0;

  data.forEach((scene, i) => {
    // Validate and clamp duration to allowed values
    let dur = scene.duration || 5;
    if (!allowedDurations.includes(dur)) {
      // Find closest allowed duration
      dur = allowedDurations.reduce((prev, curr) =>
        Math.abs(curr - dur) < Math.abs(prev - dur) ? curr : prev
      );
    }

    results.push({
      ...scene,
      scene_index: scene.scene_index ?? i,
      start_time: currentTime,
      end_time: currentTime + dur,
      duration: dur,
      audio_url: baseData.audioUrl,
      upload_ts: baseData.timestamp,
      total_duration: baseData.totalDuration
    });
    
    currentTime += dur;
  });

  if (results.length === 0) {
    throw new Error('No scenes parsed from AI response');
  }

  // Log total for debugging
  const totalPlanned = results.reduce((sum, r) => sum + r.duration, 0);
  console.log(`   📊 Planned ${results.length} scenes, total ${totalPlanned}s (audio: ${baseData.totalDuration}s)`);

  return results;
}

module.exports = {
  parseGeminiAnalysis,
  cleanJson,
  splitToScenes
};
