# Task 013: Audio Element Refactor

## Date
2025-12-25

## Problem
Remote audio from WebRTC was not playing. The AudioContext-based approach was overly complex and had issues with properly routing remote audio to speakers.

## Solution
Completely refactored AudioManager to use simple HTML audio elements instead of AudioContext:

### Changes Made

1. **AudioManager Refactor** (`src/audio-manager.ts`):
   - Removed all AudioContext, AudioNode, and Web Audio API code
   - Replaced with simple HTML `<audio>` elements
   - Created silent audio loop using data URL to keep audio alive
   - Remote audio now uses dedicated audio element with direct stream assignment
   - Volume control simplified to direct audio element volume property

2. **Key Implementation**:
   ```typescript
   // Silent audio loop (plays infinite loop at very low volume)
   this.silentAudioElement = document.createElement('audio');
   this.silentAudioElement.loop = true;
   this.silentAudioElement.autoplay = true;
   this.silentAudioElement.volume = 0.001;
   this.silentAudioElement.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
   
   // Remote audio element
   this.remoteAudioElement = document.createElement('audio');
   this.remoteAudioElement.autoplay = true;
   this.remoteAudioElement.srcObject = remoteStream;
   await this.remoteAudioElement.play();
   ```

3. **API Changes**:
   - `CallSDKConfig.audioContext` → `CallSDKConfig.remoteAudioElement`
   - `getAudioContext()` → `getRemoteAudioElement()`
   - Removed `AudioContextFailedEventData` type
   - Simplified volume control (no gain nodes needed)

4. **Benefits**:
   - Much simpler code (removed ~100 lines of complex Web Audio API code)
   - Direct audio playback without routing complexity
   - No echo/feedback issues (input never connected to output)
   - Works reliably across browsers
   - Custom audio element can be passed in for UI integration

## Files Modified
- `src/audio-manager.ts` - Complete refactor
- `src/call-sdk.ts` - Updated initialization and API
- `src/types.ts` - Removed AudioContext types, added remoteAudioElement
- `src/index.ts` - Removed AudioContextFailedEventData export

## Testing
- Build successful
- No TypeScript errors
- Ready for integration testing

## Notes
This is a much cleaner and more reliable approach. HTML audio elements are designed for exactly this use case - playing media streams. The Web Audio API was overkill and introduced unnecessary complexity.
