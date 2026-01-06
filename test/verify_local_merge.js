
const LocalVideoService = require('../src/services/localVideoService');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

// Setup test environment
const TEST_DIR = path.join(__dirname, 'test_assets');
if (!fs.existsSync(TEST_DIR)) fs.mkdirSync(TEST_DIR);

// Helpers to generate dummy assets
function generateDummyAssets() {
    console.log('Generating dummy assets...');
    const vid1 = path.join(TEST_DIR, 'vid1.mp4');
    const vid2 = path.join(TEST_DIR, 'vid2.mp4');
    const vid3 = path.join(TEST_DIR, 'vid3.mp4');
    const aud = path.join(TEST_DIR, 'audio.mp3');

    // Generate 3s video red
    if (!fs.existsSync(vid1)) {
        execSync(`"${ffmpegPath}" -y -f lavfi -i color=c=red:s=640x480:d=3 -c:v libx264 -pix_fmt yuv420p "${vid1}"`, { stdio: 'inherit' });
    }
    // Generate 3s video blue
    if (!fs.existsSync(vid2)) {
        execSync(`"${ffmpegPath}" -y -f lavfi -i color=c=blue:s=640x480:d=3 -c:v libx264 -pix_fmt yuv420p "${vid2}"`, { stdio: 'inherit' });
    }
    // Generate 3s video green
    if (!fs.existsSync(vid3)) {
        execSync(`"${ffmpegPath}" -y -f lavfi -i color=c=green:s=640x480:d=3 -c:v libx264 -pix_fmt yuv420p "${vid3}"`, { stdio: 'inherit' });
    }
    // Generate 5s audio silence/sine
    if (!fs.existsSync(aud)) {
        execSync(`"${ffmpegPath}" -y -f lavfi -i "sine=frequency=1000:duration=5" -c:a libmp3lame "${aud}"`, { stdio: 'inherit' });
    }

    return { vid1, vid2, vid3, aud };
}

// Mock S3 Service
class MockS3Service {
    async upload(key, body, contentType) {
        console.log(`[MockS3] Uploading ${key} (${body.length} bytes, ${contentType})`);
        return { Key: key, Location: 'http://mock-s3-url/' + key };
    }
}

// Test Class extending LocalVideoService to avoid real downloads
class TestVideoService extends LocalVideoService {
    constructor() {
        super(new MockS3Service());
        // Map fake URLs to local paths
        this.urlMap = {};
    }

    setMap(url, localPath) {
        this.urlMap[url] = localPath;
    }

    async downloadFile(url, destPath) {
        console.log(`[Test] downloading ${url} -> ${destPath}`);
        if (this.urlMap[url]) {
            fs.copyFileSync(this.urlMap[url], destPath);
        } else {
            throw new Error('URL not found in test map: ' + url);
        }
    }
}

async function runTest() {
    try {
        const assets = generateDummyAssets();

        const service = new TestVideoService();
        service.setMap('http://test/vid1.mp4', assets.vid1);
        service.setMap('http://test/vid2.mp4', assets.vid2);
        service.setMap('http://test/vid3.mp4', assets.vid3);
        service.setMap('http://test/audio.mp3', assets.aud);

        const mergeData = {
            video_urls: ['http://test/vid1.mp4', 'http://test/vid2.mp4', 'http://test/vid3.mp4'],
            durations: [3, 3, 3],
            audio_url: 'http://test/audio.mp3',
            count: 3,
            total_video_duration: 9
        };

        console.log('Starting merge test...');
        console.log('Expected Sequence: vid1 -> vid2 -> vid3');
        const resultUrl = await service.mergeVideos(mergeData);

        console.log('✅ Merge successful!');
        console.log('Result URL (Mock):', resultUrl);

    } catch (error) {
        console.error('❌ Test Failed:', error);
        process.exit(1);
    } finally {
        // Cleanup test assets if desired, or leave them for inspection
        // fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
}

runTest();
