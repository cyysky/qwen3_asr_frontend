require('dotenv').config();

const express = require('express');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const FormData = require('form-data');
const axios = require('axios');

const app = express();

const HOST = process.env.HOST || '0.0.0.0';
const PORT = process.env.PORT || 3000;
const ASR_API_URL = process.env.ASR_API_URL || 'http://localhost:9801';
const ASR_API_KEY = process.env.ASR_API_KEY || '';
const ASR_MODEL = process.env.ASR_MODEL || 'qwen3-asr-1.7b';
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE) || 104857600;

// Middleware
app.use(cors());
app.use(express.static('public'));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    const allowedAudioMimes = ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/flac', 'audio/ogg', 'audio/webm'];
    const allowedVideoMimes = ['video/mp4', 'video/x-msvideo', 'video/quicktime', 'video/x-matroska', 'video/webm'];
    const allowedExts = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.webm', '.mp4', '.avi', '.mov', '.mkv'];

    const ext = path.extname(file.originalname).toLowerCase();
    const isAllowedExt = allowedExts.includes(ext);
    const isAllowedMime = allowedAudioMimes.includes(file.mimetype) || allowedVideoMimes.includes(file.mimetype);

    // Accept if either mime type or extension is valid
    if (isAllowedMime || isAllowedExt) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Please upload audio or video file.'));
    }
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Transcribe endpoint
app.post('/api/transcribe', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const uploadedFilePath = req.file.path;
    const fileExt = path.extname(req.file.originalname).toLowerCase();
    const isVideo = ['.mp4', '.avi', '.mov', '.mkv', '.webm'].includes(fileExt);
    const isWav = fileExt === '.wav';

    let audioFilePath = uploadedFilePath;

    // Convert to wav if video or non-wav audio (use 8kHz for speech recognition to keep size small)
    if (isVideo || !isWav) {
      audioFilePath = uploadedFilePath + '.wav';

      await new Promise((resolve, reject) => {
        ffmpeg(uploadedFilePath)
          .audioChannels(1)
          .audioFrequency(8000)  // 8kHz is sufficient for speech recognition
          .audioCodec('pcm_s16le')
          .format('wav')
          .output(audioFilePath)
          .on('end', resolve)
          .on('error', reject)
          .run();
      });

      // Remove original file after conversion
      if (fs.existsSync(uploadedFilePath) && uploadedFilePath !== audioFilePath) {
        fs.unlinkSync(uploadedFilePath);
      }
    }

    // Check file size and split into chunks if too large (vLLM limit ~40MB)
    let audioChunks = [audioFilePath];
    const stats = fs.statSync(audioFilePath);
    const fileSizeMB = stats.size / (1024 * 1024);
    console.log(`Audio file size: ${fileSizeMB.toFixed(2)} MB`);

    if (fileSizeMB > 25) {
      console.log('Splitting audio into chunks...');
      // Get audio duration
      const duration = await new Promise((resolve, reject) => {
        ffmpeg.ffprobe(audioFilePath, (err, metadata) => {
          if (err) reject(err);
          else resolve(metadata.format.duration);
        });
      });

      const maxChunkSizeMB = 20; // Leave some margin
      const bytesPerSecond = stats.size / duration;
      const maxSecondsPerChunk = (maxChunkSizeMB * 1024 * 1024) / bytesPerSecond;
      const numChunks = Math.ceil(duration / maxSecondsPerChunk);
      console.log(`Duration: ${duration.toFixed(0)}s, splitting into ${numChunks} chunks`);

      audioChunks = [];
      const chunkDir = uploadedFilePath + '_chunks';
      if (!fs.existsSync(chunkDir)) {
        fs.mkdirSync(chunkDir, { recursive: true });
      }

      for (let i = 0; i < numChunks; i++) {
        const startTime = i * maxSecondsPerChunk;
        const chunkPath = path.join(chunkDir, `chunk_${i}.wav`);
        await new Promise((resolve, reject) => {
          ffmpeg(audioFilePath)
            .setStartTime(startTime)
            .setDuration(maxSecondsPerChunk)
            .audioChannels(1)
            .audioFrequency(8000)
            .audioCodec('pcm_s16le')
            .format('wav')
            .output(chunkPath)
            .on('end', resolve)
            .on('error', reject)
            .run();
        });
        audioChunks.push(chunkPath);
      }

      // Remove original large file
      if (fs.existsSync(audioFilePath) && audioFilePath !== uploadedFilePath) {
        fs.unlinkSync(audioFilePath);
      }
    }

    // Transcribe each chunk and combine results
    let fullTranscription = '';
    for (let i = 0; i < audioChunks.length; i++) {
      console.log(`Transcribing chunk ${i + 1}/${audioChunks.length}...`);
      const chunkPath = audioChunks[i];

      const formData = new FormData();
      formData.append('file', fs.createReadStream(chunkPath), {
        filename: 'audio.wav',
        contentType: 'audio/wav'
      });
      formData.append('model', ASR_MODEL);

      const headers = {
        ...formData.getHeaders(),
        ...(ASR_API_KEY && { 'Authorization': `Bearer ${ASR_API_KEY}` })
      };

      const apiResponse = await axios.post(
        `${ASR_API_URL}/v1/audio/transcriptions`,
        formData,
        { headers }
      );

      const result = apiResponse.data;
      const text = result.text || result.transcription || '';
      fullTranscription += (fullTranscription ? ' ' : '') + text;

      // Clean up chunk
      if (fs.existsSync(chunkPath)) {
        fs.unlinkSync(chunkPath);
      }
    }

    // Clean up chunk directory
    const chunkDir = uploadedFilePath + '_chunks';
    if (fs.existsSync(chunkDir)) {
      fs.rmSync(chunkDir, { recursive: true, force: true });
    }

    const result = { text: fullTranscription };

    // Clean up audio file
    if (fs.existsSync(audioFilePath)) {
      fs.unlinkSync(audioFilePath);
    }

    res.json({
      success: true,
      transcription: result.text || result.transcription || result
    });

  } catch (error) {
    console.error('Transcription error:', error);

    // Cleanup on error
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    const audioPath = req.file ? req.file.path + '.wav' : null;
    if (audioPath && fs.existsSync(audioPath)) {
      fs.unlinkSync(audioPath);
    }

    const errorMessage = error.response?.data?.error?.message || error.message || 'Transcription failed';
    const errorStatus = error.response?.status || 500;
    res.status(errorStatus).json({
      error: errorMessage
    });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 100MB.' });
    }
  }
  res.status(400).json({ error: error.message });
});

app.listen(PORT, HOST, () => {
  console.log(`ASR Transcription App running at http://${HOST}:${PORT}`);
  console.log(`vLLM ASR API: ${ASR_API_URL}`);
});