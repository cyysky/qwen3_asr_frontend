# ASR Transcription App - Development Notes

## vLLM ASR API Integration Fix

### Problem
When calling vLLM's `/v1/audio/transcriptions` endpoint from Node.js, using the native `fetch` API with `FormData` causes a 400 error:
```
{"detail":"There was an error parsing the body"}
```
or
```
{'type': 'missing', 'loc': ('body', 'file'), 'msg': 'Field required'}
```

### Root Cause
Node.js `fetch` does not properly handle the multipart/form-data boundary headers when using `FormData`. The boundary string is not correctly set in the Content-Type header, causing the vLLM server to fail parsing the request body.

### Solution
Use `axios` instead of `fetch` for multipart form data requests to vLLM.

```javascript
// CORRECT - using axios
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const formData = new FormData();
formData.append('file', fs.createReadStream(audioFilePath), {
  filename: 'audio.wav',
  contentType: 'audio/wav'
});

const response = await axios.post(
  `${ASR_API_URL}/v1/audio/transcriptions?model=${ASR_MODEL}`,
  formData,
  { headers: formData.getHeaders() }
);
```

### Key Points
1. Always use `axios` for vLLM audio transcription API calls
2. Pass model as query parameter, not in form data
3. Include filename and contentType in the FormData append options
4. Use `formData.getHeaders()` to get correct Content-Type header
5. Add Authorization header with Bearer token if API key is configured

## Large File Handling

### Problem
vLLM ASR API has a ~40MB file size limit. Long audio files (e.g., 59 minutes) exceed this limit even at 8kHz mono WAV format.

### Solution
Automatically split large files into chunks (~20MB each) and transcribe each chunk separately, then combine results.

```javascript
// Split audio into chunks
const duration = await getAudioDuration(audioFilePath);
const maxChunkSizeMB = 20;
const numChunks = Math.ceil(duration * bytesPerSecond / (maxChunkSizeMB * 1024 * 1024));

// Transcribe each chunk
for (const chunk of chunks) {
  const result = await transcribe(chunk);
  fullTranscription += result.text + ' ';
}
```

## Project Structure
```
/home/chong/enterprise_agent_1/
├── server.js          # Express backend
├── public/
│   └── index.html     # Frontend UI
├── .env               # Environment config
├── .env.example       # Environment template
├── package.json       # Dependencies
├── SPEC.md            # Specification
└── CLAUDE.md          # This file
```

## Running the App
```bash
npm install
npm start
```
Server runs on `http://0.0.0.0:3000` (configurable via .env)

## Dependencies
- express, cors - Web server
- multer - File upload handling
- fluent-ffmpeg - Video to audio conversion
- axios - HTTP client (REQUIRED for vLLM API)
- form-data - Multipart form handling
- dotenv - Environment variables