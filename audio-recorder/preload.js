const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('audioRecorderAPI', {
  getSourceId: () => ipcRenderer.invoke('audio-recorder:get-source'),
  setRecordingState: (value) => ipcRenderer.invoke('audio-recorder:set-state', value),
  saveRecording: (arrayBuffer) => ipcRenderer.invoke('audio-recorder:save', { arrayBuffer }),
  onToggle: (callback) => ipcRenderer.on('audio-recorder:toggle', () => callback()),
});
