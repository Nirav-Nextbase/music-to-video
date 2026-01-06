
const LocalVideoService = require('../src/services/localVideoService');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');

console.log('Testing FFmpeg configuration...');
console.log('FFmpeg Path:', ffmpegPath);

ffmpeg.setFfmpegPath(ffmpegPath);

ffmpeg.getAvailableFormats(function (err, formats) {
    if (err) {
        console.error('Error getting formats:', err);
    } else {
        console.log('FFmpeg is working! Available formats count:', Object.keys(formats).length);
        console.log('MP4 available:', 'mp4' in formats);
    }
});

try {
    const service = new LocalVideoService();
    console.log('LocalVideoService instantiated successfully.');
} catch (e) {
    console.error('Error instantiating LocalVideoService:', e);
}
