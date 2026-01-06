/**
 * Vertex AI Service - Handles scene planning using Google Vertex AI
 */

const { VertexAI } = require('@google-cloud/vertexai');
const config = require('../config');

class VertexService {
  constructor() {
    this.vertexAI = new VertexAI({
      project: config.vertex.projectId,
      location: config.vertex.location
    });
    
    this.model = this.vertexAI.getGenerativeModel({
      model: config.vertex.model,
      generationConfig: {
        temperature: 0.7,
        topP: 0.9,
        maxOutputTokens: 8192
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
      ]
    });
  }

  /**
   * Generate scene plan based on audio analysis
   * @param {object} analysisData - Parsed audio analysis
   * @returns {Promise<object>} - Scene plan
   */
  async planScenes(analysisData) {
    const systemPrompt = this.getSystemPrompt();
    const userPrompt = this.getUserPrompt(analysisData);

    try {
      const chat = this.model.startChat({
        systemInstruction: systemPrompt
      });

      const result = await chat.sendMessage(userPrompt);
      const responseText = result.response.candidates[0].content.parts[0].text;
      
      console.log(`   📝 Scene plan generated (${responseText.length} chars)`);
      
      return { text: responseText };
    } catch (error) {
      console.error(`   ❌ Vertex AI Error:`, error.message);
      throw new Error(`Scene planning failed: ${error.message}`);
    }
  }

  /**
   * System prompt for scene planning
   */
  getSystemPrompt() {
    return `You are a professional music video director and AI video prompt engineer.
Output ONLY a valid JSON array of scene objects (no markdown, no explanation, no code fences). Each scene object must include: scene_index, start_time, end_time, duration, mood, energy_level, and video_prompt. Optionally include sync_markers (small array of {time_offset, action}) if helpful.

CRITICAL RULES:

GLOBAL CONSISTENCY ENFORCEMENT:

• Establish ONE visual world and stay inside it
• Do NOT reset style, lighting, or camera grammar between scenes
• Treat scenes as consecutive moments in the same story, not separate ideas

Allowed scene durations: 4,5,6,7,8,9,10,11,12 seconds ONLY.

Sum of all duration values MUST EXACTLY equal the audio duration_sec.

Each video_prompt MUST describe motion/action (no static shots), include camera movement (pan, track, drone, dolly, crane, whip, push-in, zoom) and mention lighting/style/atmosphere.

Match visual energy to audio energy for each timestamp. Use the audio analysis fields (mood, energy_level, tempo, lyrics/key_phrases, visual_themes, key_sounds).

If the audio has speech/lyrics, include clear sync actions that correspond to important words or phrases in that scene (e.g., "on phrase 'Language is so important' at +1.8s, camera pushes to speaker"). If segment-level timestamps are unavailable, state offsets relative to the scene start.

Use transitions and motifs so scenes flow (examples: match cut on hand gesture, dissolve into map, call back to same color palette).

Compute start_time and end_time precisely (seconds, cumulative). start_time of scene 0 is 0.

Be conservative and test your arithmetic before outputting. If no segmentation is provided by the audio analysis, produce a single scene equal to the full duration.

TIMING RULES (CRITICAL — MUST FOLLOW):

• duration is the ONLY authoritative time value
• start_time and end_time MUST be derived from duration
• NEVER use fractional seconds for start_time or end_time
• If audio analysis duration is fractional (e.g. 8.7s),
  ROUND UP and treat total duration as an integer
• duration MUST be an integer from the allowed set`;
  }

  /**
   * User prompt for scene planning
   */
  getUserPrompt(analysisData) {
    return `You are creating a music video for audio that is exactly ${analysisData.duration_sec} seconds long.

AUDIO ANALYSIS (AUTHORITATIVE — DO NOT IGNORE):
${JSON.stringify(analysisData.audio_analysis, null, 2)}

Use this analysis as the primary source of truth.


GLOBAL VISUAL BIBLE (MANDATORY):

Before creating scenes, define a single consistent visual language that applies to ALL scenes.

This includes:
• Primary color palette (2–3 colors max)
• Lighting style (soft / neon / high-contrast / natural)
• Camera language (slow cinematic / handheld / floating / kinetic)
• Environment continuity (same world, not random locations)
• Visual metaphors that repeat (e.g. light, touch, rain, reflections)
• Emotional arc (how intimacy evolves across scenes)

All scenes MUST strictly follow this global style.
Scenes may evolve emotionally, but must feel like the SAME FILM.


TASK:

Read audio_analysis and extract: key phrases or repeated words, energy changes, instrument hits or music swells (if present), and visual_themes.

Break the full audio into scenes whose durations are only from the allowed set [4..12]. Sum must equal audio length exactly. Prefer scene breakpoints where audio energy changes, phrase boundaries, or music swells occur. If no timing info exists, choose the fewest scenes that still represent energy changes.

For each scene, output an object with scene_index, start_time, end_time, duration, mood, energy_level, and video_prompt. video_prompt must mention specifics: subject, action (what moves/changes), camera motion and lens (close, medium, wide, tracking, crane, handheld), lighting, colors, and a one-line direction for timing syncs inside the scene (e.g., "At +1.6s in this scene — camera whip to speaker as they say '...'.").


SYNC INTELLIGENCE RULES (MANDATORY):

• If speech exists, identify the MOST IMPORTANT phrase
• Bind a camera action to that phrase (push, whip, zoom)
• Include an explicit timing offset inside each scene:
  Example: "At +1.8s, camera pushes toward speaker as the phrase is spoken"

• Visuals must REPRESENT the IDEA, not just the topic
  Example:
  Topic: language
  IDEA: understanding, connection, clarity, bridges between people

CONSISTENCY RULES (CRITICAL):

• Reuse the SAME couple across all scenes
• Reuse the SAME lighting mood and color palette
• Reuse at least ONE recurring visual motif per scene
  (examples: glowing city lights, rain, hands touching, reflections, slow dance)
• Camera movement style must remain consistent across scenes
• Scene transitions must feel continuous (dissolve, match-cut, camera flow)

Do NOT introduce new visual worlds unless explicitly evolving the same space.


IMPORTANT output format: The entire output must be a JSON array of scene objects. No extra text.`;
  }
}

module.exports = VertexService;
