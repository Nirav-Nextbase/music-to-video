/**
 * Gemini Scene Planner - Alternative to Vertex AI
 * Use this if you don't have Vertex AI set up
 * 
 * To use this instead of Vertex:
 * 1. In middleware/musicToVideo.js, change:
 *    const VertexService = require('../services/vertexService');
 *    to:
 *    const VertexService = require('../services/geminiScenePlanner');
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');

class GeminiScenePlanner {
  constructor() {
    this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);
    this.model = this.genAI.getGenerativeModel({ 
      model: config.gemini.model,
      generationConfig: {
        temperature: 0.7,
        topP: 0.9,
        maxOutputTokens: 8192
      }
    });
  }

  /**
   * Generate scene plan based on audio analysis
   * @param {object} analysisData - Parsed audio analysis
   * @returns {Promise<object>} - Scene plan
   */
  async planScenes(analysisData) {
    const prompt = this.buildPrompt(analysisData);

    try {
      const result = await this.model.generateContent(prompt);
      const responseText = result.response.text();
      
      console.log(`   📝 Scene plan generated (${responseText.length} chars)`);
      
      return { text: responseText };
    } catch (error) {
      console.error(`   ❌ Gemini Scene Planning Error:`, error.message);
      throw new Error(`Scene planning failed: ${error.message}`);
    }
  }

  /**
   * Build the scene planning prompt
   */
  buildPrompt(analysisData) {
    return `You are a professional music video director and AI video prompt engineer.

TASK: Create a scene plan for a music video.

AUDIO INFORMATION:
- Total Duration: ${analysisData.duration_sec} seconds
- Analysis: ${JSON.stringify(analysisData.audio_analysis, null, 2)}

RULES:
1. Output ONLY a valid JSON array of scene objects
2. No markdown, no explanation, no code fences
3. Allowed scene durations: 4, 5, 6, 7, 8, 9, 10, 11, 12 seconds ONLY
4. Sum of all durations MUST equal exactly ${analysisData.duration_sec} seconds
5. Each scene needs: scene_index, start_time, end_time, duration, mood, energy_level, video_prompt

SCENE REQUIREMENTS:
- video_prompt must describe motion/action (no static shots)
- Include camera movement (pan, track, dolly, crane, push-in, zoom)
- Mention lighting, style, atmosphere
- Match visual energy to audio energy
- Maintain visual consistency across all scenes (same color palette, lighting style)

VISUAL CONSISTENCY:
- Use ONE visual world throughout
- Same color palette (2-3 colors max)
- Consistent camera style
- Recurring visual motifs

Example scene object:
{
  "scene_index": 0,
  "start_time": 0,
  "end_time": 8,
  "duration": 8,
  "mood": "building anticipation",
  "energy_level": 6,
  "video_prompt": "Cinematic wide shot of urban cityscape at dusk, warm amber and deep blue tones, camera slowly pushing forward through empty streets, golden light reflecting off glass buildings, soft ambient glow"
}

Generate the complete scene plan now as a JSON array:`;
  }
}

module.exports = GeminiScenePlanner;
