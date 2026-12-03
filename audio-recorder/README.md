# System Audio Recorder

An isolated Windows/Electron feature for manually recording the computer's default audio output.

## Controls
- **Ctrl + Shift + A**: start recording; press again to stop and save.
- The dedicated recorder window is shown while the feature is used and displays a clear recording indicator and elapsed time.
- A Start/Stop button is also available in that window.

## Output
Files are saved to:

`Documents/Overlay Audio Recordings/`

The recorder captures system loopback audio and converts it to **WAV (PCM signed 16-bit, 44.1 kHz, stereo)** using the repository's existing `ffmpeg-static` dependency. WAV is broadly supported by Windows, macOS, Linux, common media players, and audio editors. It is larger than compressed formats.

Temporary WebM/Opus data is written to the operating-system temp directory only during conversion and removed afterward.

## Limitations
- This implementation targets Windows desktop loopback capture through Electron/Chromium's desktop audio capture constraints.
- It records the default desktop output mix, not a separately selected application or individual output device.
- Validate that the active Windows output device exposes loopback capture on the target machine.
- Recording should only be used where the user has permission to record the audio and any required participants have been informed.
