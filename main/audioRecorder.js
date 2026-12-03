const { app, BrowserWindow, ipcMain, desktopCapturer } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

let recorderWindow = null;
let windowReady = null;
let recordingActive = false;

function createWindow() {
  if (recorderWindow && !recorderWindow.isDestroyed()) return Promise.resolve(recorderWindow);
  recorderWindow = new BrowserWindow({
    width: 390,
    height: 235,
    minWidth: 350,
    minHeight: 220,
    resizable: true,
    show: false,
    title: 'System Audio Recorder',
    backgroundColor: '#10131a',
    webPreferences: {
      preload: path.join(__dirname, '..', 'audio-recorder', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  windowReady = new Promise((resolve, reject) => {
    recorderWindow.once('ready-to-show', () => resolve(recorderWindow));
    recorderWindow.webContents.once('did-fail-load', (_event, code, description) => {
      reject(new Error(`Audio recorder window failed to load: ${description} (${code})`));
    });
  });
  recorderWindow.on('closed', () => {
    recorderWindow = null;
    windowReady = null;
    recordingActive = false;
  });
  recorderWindow.loadFile(path.join(__dirname, '..', 'audio-recorder', 'index.html'));
  return windowReady;
}

function registerAudioRecorder() {
  ipcMain.handle('audio-recorder:get-source', async () => {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 0, height: 0 },
    });
    if (!sources.length) throw new Error('No desktop audio source is available.');
    return sources[0].id;
  });

  ipcMain.handle('audio-recorder:set-state', (_event, isRecording) => {
    recordingActive = Boolean(isRecording);
    return { ok: true };
  });

  ipcMain.handle('audio-recorder:save', async (_event, { arrayBuffer }) => {
    let inputPath;
    let outputPath;
    try {
      const bytes = Buffer.isBuffer(arrayBuffer)
        ? arrayBuffer
        : arrayBuffer instanceof ArrayBuffer
          ? Buffer.from(arrayBuffer)
          : ArrayBuffer.isView(arrayBuffer)
            ? Buffer.from(arrayBuffer.buffer, arrayBuffer.byteOffset, arrayBuffer.byteLength)
            : null;
      if (!bytes || bytes.length === 0) throw new Error('The audio recording is empty.');

      const recordingsDirectory = path.join(app.getPath('documents'), 'Overlay Audio Recordings');
      await fs.promises.mkdir(recordingsDirectory, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      inputPath = path.join(os.tmpdir(), `overlay-audio-${process.pid}-${Date.now()}.webm`);
      outputPath = path.join(recordingsDirectory, `system-audio-${timestamp}.wav`);
      await fs.promises.writeFile(inputPath, bytes);

      await new Promise((resolve, reject) => {
        const ffmpeg = spawn(ffmpegPath, [
          '-hide_banner', '-loglevel', 'error', '-y',
          '-i', inputPath,
          '-vn',
          '-acodec', 'pcm_s16le',
          '-ar', '44100',
          '-ac', '2',
          outputPath,
        ]);
        let stderr = '';
        ffmpeg.stderr.on('data', chunk => { stderr += chunk.toString(); });
        ffmpeg.once('error', reject);
        ffmpeg.once('close', code => {
          if (code === 0) resolve();
          else reject(new Error(`Audio conversion failed (FFmpeg ${code}): ${stderr.slice(-1500)}`));
        });
      });

      const stat = await fs.promises.stat(outputPath);
      if (!stat.size) throw new Error('The converted WAV file is empty.');
      return { ok: true, filePath: outputPath, fileName: path.basename(outputPath), size: stat.size };
    } catch (error) {
      if (outputPath) await fs.promises.rm(outputPath, { force: true }).catch(() => {});
      return { ok: false, error: error.message || 'Could not save the audio recording.' };
    } finally {
      if (inputPath) await fs.promises.rm(inputPath, { force: true }).catch(() => {});
      recordingActive = false;
    }
  });

  return async function toggleAudioRecorder() {
    const win = await createWindow();
    if (!win || win.isDestroyed()) return;
    win.show();
    win.focus();
    win.webContents.send('audio-recorder:toggle');
  };
}

app.on('before-quit', () => {
  if (recorderWindow && !recorderWindow.isDestroyed()) recorderWindow.destroy();
});

module.exports = { registerAudioRecorder };
