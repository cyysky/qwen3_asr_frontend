# ASR Transcription Tool

A web application for transcribing audio and video files using vLLM ASR API.

## Features

- Drag & drop file upload
- Supports audio files: MP3, WAV, M4A, FLAC, OGG, WebM
- Supports video files: MP4, AVI, MOV, MKV, WebM (automatically extracts audio)
- **Long file support**: Files over 25MB are automatically split into chunks and transcribed in parts
- Real-time transcription via vLLM Qwen3-ASR model
- Copy transcription to clipboard
- Dark theme UI

## Quick Start

```bash
# Install dependencies
npm install

# Start the server
npm start
```

The app will be available at `http://0.0.0.0:3000`

## Configuration

Copy `.env.example` to `.env` and adjust settings:

```env
HOST=0.0.0.0
PORT=3000
ASR_API_URL=http://localhost:9801
ASR_MODEL=qwen3-asr-1.7b
MAX_FILE_SIZE=104857600
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Frontend UI |
| `/api/health` | GET | Health check |
| `/api/transcribe` | POST | Upload and transcribe file |

## Usage

1. Open the web interface
2. Drag and drop an audio/video file or click to browse
3. Wait for transcription to complete
4. Copy the result or upload another file

## Dependencies

- **express** - Web server
- **multer** - File upload handling
- **fluent-ffmpeg** - Video to audio conversion
- **axios** - HTTP client (required for vLLM API)
- **form-data** - Multipart form handling
- **cors** - Cross-origin support
- **dotenv** - Environment variables

## Important Note

This application uses `axios` instead of `fetch` for calling the vLLM ASR API. Node.js `fetch` does not properly handle multipart/form-data boundaries, which causes transcription requests to fail. See `CLAUDE.md` for technical details.