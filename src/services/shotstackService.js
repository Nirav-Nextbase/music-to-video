/**
 * Shotstack Service - Handles video merging and rendering
 */

const config = require('../config');

class ShotstackService {
  constructor() {
    this.apiKey = config.shotstack.apiKey;
    this.apiUrl = config.shotstack.apiUrl;
    this.pollInterval = config.shotstack.pollInterval;
    this.maxPollAttempts = config.shotstack.maxPollAttempts;
  }

  /**
   * Merge videos with audio using Shotstack
   * @param {object} mergeData - Object containing video_urls, durations, audio_url
   * @returns {Promise<string>} - Final video URL
   */
  async mergeVideos(mergeData) {
    // Build the Shotstack payload
    const payload = this.buildPayload(mergeData);
    
    // Submit the render job
    const renderId = await this.submitRender(payload);
    console.log(`   🎬 Render submitted: ${renderId}`);
    
    // Poll for completion
    const finalUrl = await this.pollRenderStatus(renderId);
    
    return finalUrl;
  }

  /**
   * Build Shotstack timeline payload
   * @param {object} data - Merge data
   * @returns {object} - Shotstack payload
   */
  buildPayload(data) {
    const { video_urls, durations, audio_url } = data;
    
    // Build video clips with exact timings
    let currentStart = 0;
    const clips = video_urls.map((url, i) => {
      const clipDuration = durations[i] || 5;
      const clip = {
        asset: {
          type: 'video',
          src: url
        },
        start: currentStart,
        length: clipDuration
      };
      currentStart += clipDuration;
      return clip;
    });

    const totalDuration = currentStart;

    // Build the complete payload
    return {
      timeline: {
        tracks: [
          {
            clips: clips
          },
          {
            clips: [
              {
                asset: {
                  type: 'audio',
                  src: audio_url,
                  volume: 1
                },
                start: 0,
                length: totalDuration
              }
            ]
          }
        ]
      },
      output: {
        format: config.video.outputFormat,
        resolution: config.video.outputResolution,
        aspectRatio: config.video.aspectRatio
      }
    };
  }

  /**
   * Submit render job to Shotstack
   * @param {object} payload - Shotstack payload
   * @returns {Promise<string>} - Render ID
   */
  async submitRender(payload) {
    const response = await fetch(`${this.apiUrl}/render`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Shotstack submit failed: ${response.status} - ${errorText}`);
    }

    const result = await response.json();
    return result.response.id;
  }

  /**
   * Poll for render status
   * @param {string} renderId - The render ID
   * @returns {Promise<string>} - Final video URL
   */
  async pollRenderStatus(renderId) {
    let attempts = 0;

    while (attempts < this.maxPollAttempts) {
      attempts++;
      
      const response = await fetch(`${this.apiUrl}/render/${renderId}`, {
        headers: {
          'x-api-key': this.apiKey
        }
      });

      if (!response.ok) {
        throw new Error(`Shotstack poll failed: ${response.status}`);
      }

      const result = await response.json();
      const status = result.response.status;

      if (status === 'done') {
        console.log(`   ✅ Render complete after ${attempts} polls`);
        return result.response.url;
      }

      if (status === 'failed') {
        throw new Error(`Shotstack render failed: ${result.response.error || 'Unknown error'}`);
      }

      console.log(`   ⏳ Render status: ${status}, waiting ${this.pollInterval/1000}s...`);
      await this.sleep(this.pollInterval);
    }

    throw new Error('Shotstack render timeout - exceeded maximum poll attempts');
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = ShotstackService;
