/**
 * FAL AI Service - Handles text-to-video generation
 */

const config = require('../config');

class FalService {
  constructor() {
    this.apiKey = config.fal.apiKey;
    this.endpoint = config.fal.textToVideoEndpoint;
    this.pollInterval = config.fal.pollInterval;
    this.maxPollAttempts = config.fal.maxPollAttempts;
  }

  /**
   * Generate videos for all scenes
   * @param {Array} scenes - Array of scene objects
   * @returns {Promise<Array>} - Array of video results
   */
  async generateVideos(scenes) {
    console.log(`   🎬 Submitting ${scenes.length} scenes to FAL AI...`);
    
    // Submit all scenes in parallel
    const submissions = await Promise.all(
      scenes.map(scene => this.submitScene(scene))
    );
    
    console.log(`   ⏳ Polling for completion...`);
    
    // Poll for all results
    const results = await this.pollAllResults(submissions, scenes);
    
    return results;
  }

  /**
   * Submit a single scene for video generation
   * @param {object} scene - Scene object with video_prompt
   * @returns {Promise<object>} - Submission result with request_id
   */
  async submitScene(scene) {
    const payload = {
      prompt: scene.video_prompt,
      aspect_ratio: config.video.aspectRatio,
      resolution: config.video.resolution,
      duration: String(scene.duration)
    };

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Key ${this.apiKey}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`FAL submission failed: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      
      return {
        request_id: result.request_id,
        status_url: result.status_url,
        scene_index: scene.scene_index,
        duration: scene.duration,
        start_time: scene.start_time,
        end_time: scene.end_time
      };
    } catch (error) {
      console.error(`   ❌ Scene ${scene.scene_index} submission error:`, error.message);
      throw error;
    }
  }

  /**
   * Poll for status of a single request
   * @param {string} requestId - The request ID
   * @returns {Promise<object>} - Status result
   */
  async pollStatus(requestId) {
    const statusUrl = `https://queue.fal.run/fal-ai/seedance/requests/${requestId}/status`;
    
    const response = await fetch(statusUrl, {
      headers: {
        'Authorization': `Key ${this.apiKey}`
      }
    });

    if (!response.ok) {
      throw new Error(`Status poll failed: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Get the final result for a completed request
   * @param {string} requestId - The request ID
   * @returns {Promise<object>} - Final result with video URL
   */
  async getResult(requestId) {
    const resultUrl = `https://queue.fal.run/fal-ai/seedance/requests/${requestId}`;
    
    const response = await fetch(resultUrl, {
      headers: {
        'Authorization': `Key ${this.apiKey}`
      }
    });

    if (!response.ok) {
      throw new Error(`Result fetch failed: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Poll all submissions until completion
   * @param {Array} submissions - Array of submission results
   * @param {Array} scenes - Original scene data
   * @returns {Promise<Array>} - Array of final results
   */
  async pollAllResults(submissions, scenes) {
    const pendingIds = new Map(
      submissions.map(s => [s.request_id, s])
    );
    const completedResults = [];
    let attempts = 0;

    while (pendingIds.size > 0 && attempts < this.maxPollAttempts) {
      attempts++;
      
      // Poll all pending requests
      const statusPromises = Array.from(pendingIds.keys()).map(async (requestId) => {
        try {
          const status = await this.pollStatus(requestId);
          return { requestId, status: status.status, ...pendingIds.get(requestId) };
        } catch (error) {
          console.warn(`   ⚠️ Status poll error for ${requestId}: ${error.message}`);
          return { requestId, status: 'error', error: error.message };
        }
      });

      const statuses = await Promise.all(statusPromises);
      
      // Process completed requests
      for (const item of statuses) {
        if (item.status === 'COMPLETED') {
          try {
            const result = await this.getResult(item.requestId);
            const videoUrl = this.extractVideoUrl(result);
            
            completedResults.push({
              scene_index: item.scene_index,
              video_url: videoUrl,
              duration: item.duration,
              start_time: item.start_time,
              end_time: item.end_time
            });
            
            pendingIds.delete(item.requestId);
            console.log(`   ✅ Scene ${item.scene_index} completed`);
          } catch (error) {
            console.error(`   ❌ Error getting result for scene ${item.scene_index}:`, error.message);
            pendingIds.delete(item.requestId);
          }
        } else if (item.status === 'FAILED' || item.status === 'error') {
          console.error(`   ❌ Scene ${item.scene_index} failed`);
          pendingIds.delete(item.requestId);
        }
      }

      if (pendingIds.size > 0) {
        const completedCount = completedResults.length;
        const totalCount = submissions.length;
        console.log(`   ⏳ Progress: ${completedCount}/${totalCount} complete, waiting ${this.pollInterval/1000}s...`);
        await this.sleep(this.pollInterval);
      }
    }

    if (pendingIds.size > 0) {
      console.warn(`   ⚠️ Timeout: ${pendingIds.size} scenes did not complete`);
    }

    // Sort by scene index
    return completedResults.sort((a, b) => a.scene_index - b.scene_index);
  }

  /**
   * Extract video URL from result object
   */
  extractVideoUrl(result) {
    return result?.video?.url ||
           result?.data?.video?.url ||
           result?.output?.video?.url ||
           result?.result?.video?.url ||
           null;
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = FalService;
