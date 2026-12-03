const toggleButton = document.getElementById('toggle');
const statusText = document.getElementById('status');
const elapsedText = document.getElementById('elapsed');
const statusDot = document.getElementById('status-dot');
const messageText = document.getElementById('message');

let recorder = null;
let activeStream = null;
let chunks = [];
let recording = false;
let startedAt = 0;
let clockInterval = null;
let busy = false;

function formatDuration(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${remainder}`;
}

function setRecordingUI(value) {
  recording = value;
  statusText.textContent = value ? 'Recording system audio' : 'Ready to record';
  statusDot.classList.toggle('active', value);
  toggleButton.classList.toggle('recording', value);
  toggleButton.textContent = value ? 'Stop and save recording' : 'Start recording';
  if (clockInterval) clearInterval(clockInterval);
  if (value) {
    startedAt = Date.now();
    elapsedText.textContent = '00:00:00';
    clockInterval = setInterval(() => {
      elapsedText.textContent = formatDuration(Date.now() - startedAt);
    }, 250);
  } else {
    elapsedText.textContent = formatDuration(startedAt ? Date.now() - startedAt : 0);
  }
}

async function startRecording() {
  if (busy || recording) return;
  busy = true;
  toggleButton.disabled = true;
  messageText.textContent = 'Connecting to the default output device…';
  try {
    const sourceId = await window.audioRecorderAPI.getSourceId();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'desktop' } },
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId } },
    });
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('Windows did not provide a system-audio track. Check the selected output device and Electron loopback support.');
    }
    stream.getVideoTracks().forEach(track => track.stop());
    activeStream = new MediaStream(audioTracks);
    const mimeType = 'audio/webm;codecs=opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      throw new Error('This Electron build does not support WebM/Opus audio recording.');
    }
    chunks = [];
    recorder = new MediaRecorder(activeStream, { mimeType });
    recorder.ondataavailable = event => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    recorder.onerror = event => {
      messageText.textContent = event.error?.message || 'The audio recorder encountered an error.';
    };
    recorder.onstop = saveRecording;
    recorder.start(1000);
    await window.audioRecorderAPI.setRecordingState(true);
    setRecordingUI(true);
    messageText.textContent = 'Recording is active. Press Ctrl + Shift + A again to stop and save.';
  } catch (error) {
    if (activeStream) activeStream.getTracks().forEach(track => track.stop());
    activeStream = null;
    messageText.textContent = error.message || 'Could not start system-audio capture.';
    statusText.textContent = 'Could not start recording';
    recording = false;
  } finally {
    busy = false;
    toggleButton.disabled = false;
  }
}

async function stopRecording() {
  if (busy || !recording || !recorder) return;
  busy = true;
  toggleButton.disabled = true;
  statusText.textContent = 'Finalizing recording…';
  messageText.textContent = 'Converting to WAV and saving locally…';
  if (recorder.state !== 'inactive') recorder.stop();
  setRecordingUI(false);
  await window.audioRecorderAPI.setRecordingState(false);
}

async function saveRecording() {
  try {
    const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' });
    if (!blob.size) throw new Error('No audio data was captured.');
    const arrayBuffer = await blob.arrayBuffer();
    const result = await window.audioRecorderAPI.saveRecording(arrayBuffer);
    if (!result.ok) throw new Error(result.error);
    statusText.textContent = 'Recording saved';
    messageText.textContent = `Saved locally: ${result.filePath}`;
  } catch (error) {
    statusText.textContent = 'Save failed';
    messageText.textContent = error.message || 'Could not save the recording.';
  } finally {
    if (activeStream) activeStream.getTracks().forEach(track => track.stop());
    activeStream = null;
    recorder = null;
    chunks = [];
    startedAt = 0;
    busy = false;
    toggleButton.disabled = false;
    await window.audioRecorderAPI.setRecordingState(false);
  }
}

async function toggleRecording() {
  if (recording) await stopRecording();
  else await startRecording();
}

toggleButton.addEventListener('click', toggleRecording);
window.audioRecorderAPI.onToggle(toggleRecording);
