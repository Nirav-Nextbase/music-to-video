/**
 * Gemini Service - Handles audio analysis using Google Gemini
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');

class GeminiService {
  constructor() {
    this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);
    this.model = this.genAI.getGenerativeModel({ model: config.gemini.model });
  }

  /**
   * Analyze audio file using Gemini
   * @param {string} audioUrl - Public URL of the audio file
   * @returns {Promise<object>} - Analysis result
   */
  async analyzeAudio(audioUrl) {
    const prompt = `Analyze this audio carefully:
Output ONLY valid JSON array. No markdown, no explanation, no code blocks.

1. What is the EXACT duration in seconds? (Be precise)
2. Describe the mood, energy level (1-10), tempo
3. What genre/style is this music?
4. Describe any lyrics, vocals, or key sounds
5. What visual themes would match this audio?

Be detailed and specific.

Respond with a JSON object containing these fields:
{
  "duration": <number>,
  "mood": "<string>",
  "energy_level": <1-10>,
  "tempo": "<string like 'slow', 'medium', 'fast' or BPM>",
  "genre": "<string>",
  "lyrics": "<string or null>",
  "key_sounds": ["<sound1>", "<sound2>"],
  "visual_themes": ["<theme1>", "<theme2>"]
}`;

    try {
      // Fetch audio and convert to base64 for Gemini
      const response = await fetch(audioUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch audio: ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      const base64Audio = Buffer.from(arrayBuffer).toString('base64');
      
      // Determine MIME type from URL
      const mimeType = this.getMimeType(audioUrl);

      // Create content with audio
      const result = await this.model.generateContent([
        prompt,
        {
          inlineData: {
            mimeType: mimeType,
            data: base64Audio
          }
        }
      ]);

      const text = result.response.text();
      console.log(`   📝 Raw Gemini response: ${text.slice(0, 200)}...`);
      
      return { text };
    } catch (error) {
      console.error(`   ❌ Gemini Error:`, error.message);
      throw new Error(`Gemini audio analysis failed: ${error.message}`);
    }
  }

  /**
   * Alternative method using audio URL directly (if supported)
   */
  async analyzeAudioUrl(audioUrl) {
    const prompt = `Analyze this audio from URL: ${audioUrl}

Output ONLY valid JSON. No markdown, no explanation, no code blocks.

1. What is the EXACT duration in seconds? (Be precise)
2. Describe the mood, energy level (1-10), tempo
3. What genre/style is this music?
4. Describe any lyrics, vocals, or key sounds
5. What visual themes would match this audio?

Respond with a JSON object containing:
{
  "duration": <number>,
  "mood": "<string>",
  "energy_level": <1-10>,
  "tempo": "<string>",
  "genre": "<string>",
  "lyrics": "<string or null>",
  "key_sounds": ["<sound>"],
  "visual_themes": ["<theme>"]
}`;

    try {
      const result = await this.model.generateContent(prompt);
      const text = result.response.text();
      return { text };
    } catch (error) {
      console.error(`   ❌ Gemini URL Error:`, error.message);
      throw error;
    }
  }

  /**
   * Determine MIME type from URL
   */
  getMimeType(url) {
    const ext = url.split('.').pop()?.toLowerCase();
    const mimeTypes = {
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'ogg': 'audio/ogg',
      'flac': 'audio/flac',
      'm4a': 'audio/mp4',
      'aac': 'audio/aac'
    };
    return mimeTypes[ext] || 'audio/mpeg';
  }
}

module.exports = GeminiService;
