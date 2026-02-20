# ASR Transcription Application Specification

## Project Overview
- **Project name**: ASR Transcription Tool
- **Type**: Full-stack web application (Node.js)
- **Core functionality**: Upload audio/video files for transcription via vLLM ASR API
- **Target users**: Users who need to transcribe audio/video content

## Architecture

### Backend (Express.js)
- **Host**: 0.0.0.0 (configurable via .env)
- **Port**: 3000 (configurable via .env)
- **Endpoints**:
  - `POST /api/transcribe` - Upload file and transcribe
  - `GET /api/health` - Health check

### Frontend
- Single HTML page with embedded CSS/JS
- File upload with drag-and-drop support
- Served from `/public` directory

### Configuration
All settings managed via `.env` file:
- `HOST` - Server bind address (default: 0.0.0.0)
- `PORT` - Server port (default: 3000)
- `ASR_API_URL` - vLLM API URL (required)
- `ASR_API_KEY` - API key for authentication (required)
- `ASR_MODEL` - Model name (default: qwen3-asr-1.7b)
- `MAX_FILE_SIZE` - Max upload size in bytes (default: 209715200 = 200MB)

## Functionality Specification

### Core Features

1. **File Upload**
   - Accept audio files: mp3, wav, m4a, flac, ogg, webm
   - Accept video files: mp4, avi, mov, mkv, webm
   - Max file size: 200MB (configurable via .env)

2. **Video to Audio Conversion**
   - If video file uploaded, use ffmpeg to extract audio
   - Convert to WAV format at 8kHz mono (optimal for speech recognition)
   - Automatic compression for large files

3. **Large File Handling**
   - Files >25MB are automatically split into chunks (~20MB each)
   - Each chunk is transcribed separately
   - Transcriptions are combined into a single result
   - This allows transcribing very long audio files (e.g., 59+ minutes)

4. **Transcription**
   - Send audio to vLLM ASR API
   - Use `/v1/audio/transcriptions` endpoint with model as query param
   - Return transcribed text

4. **UI Features**
   - Drag and drop file upload
   - File type validation
   - Progress indication during transcription
   - Display transcription result
   - Copy to clipboard functionality
   - Error handling with user-friendly messages

### User Flow
1. User opens the web app
2. User drags/clicks to upload audio or video file
3. If video: system extracts audio using ffmpeg
4. System sends audio to vLLM ASR API
5. Display transcription result
6. User can copy result or upload new file

## UI/UX Specification

### Layout
- Centered container (max-width: 800px)
- Dark theme with accent colors

### Visual Design
- **Background**: Dark (#0f0f0f)
- **Container**: Slightly lighter (#1a1a1a)
- **Primary accent**: Cyan (#00d4ff)
- **Secondary accent**: Purple (#8b5cf6)
- **Text**: White (#ffffff) and gray (#a0a0a0)
- **Border radius**: 12px for cards, 8px for buttons

### Components
1. **Header**: App title with icon
2. **Upload Zone**:
   - Dashed border, hover highlight
   - Icon and instruction text
   - Click or drag to upload
3. **Progress Indicator**: Animated during processing
4. **Result Card**:
   - Transcribed text display
   - Copy button
5. **Status Messages**: Success/Error with icons

### Animations
- Fade-in for result card
- Pulse animation for processing
- Hover effects on interactive elements

## Technical Requirements

### Dependencies
- express (backend)
- multer (file upload)
- fluent-ffmpeg (audio extraction)
- cors (cross-origin)
- form-data (multipart form handling)
- axios (HTTP client for vLLM API) - **Required for proper multipart/form-data handling**
- dotenv (environment variables)

### vLLM API Integration
- Endpoint: `POST http://localhost:9801/v1/audio/transcriptions?model=qwen3-asr-1.7b`
- Model passed as query parameter
- Content-Type: multipart/form-data
- Body: file (audio file)

### Important: Axios Required
**CRITICAL**: When calling vLLM's `/v1/audio/transcriptions` endpoint with multipart form data, you MUST use `axios` instead of Node.js `fetch`. The `fetch` API does not properly handle the `FormData` boundary headers, causing "Field required" errors even when the file is included.

```javascript
// WRONG - will fail with 400 error
const formData = new FormData();
formData.append('file', fs.createReadStream(audioFilePath));
const response = await fetch(url, { body: formData }); // Doesn't work!

// CORRECT - using axios
const formData = new FormData();
formData.append('file', fs.createReadStream(audioFilePath), {
  filename: 'audio.wav',
  contentType: 'audio/wav'
});
const response = await axios.post(url, formData, {
  headers: formData.getHeaders()
});
```

## Acceptance Criteria

1. ✅ Backend starts on port 3000
2. ✅ Frontend loads at http://localhost:3000
3. ✅ Audio files can be uploaded and transcribed
4. ✅ Video files are converted to audio first
5. ✅ Transcription result displays correctly
6. ✅ Error handling works for invalid files and API failures
7. ✅ UI is responsive and visually appealing