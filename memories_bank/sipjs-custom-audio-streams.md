# SIP.js Custom Audio Streams - Critical Knowledge

## Problem Statement
When implementing custom audio management with SIP.js, the default behavior calls `navigator.mediaDevices.getUserMedia()` directly, creating its own MediaStream. This prevents using custom audio streams from AudioContext or pre-configured MediaStreams, causing issues like:
- Server recordings contain no audio
- Cannot use custom audio processing pipelines
- Cannot control which microphone/audio source is used

## Root Cause Analysis

### SIP.js Architecture
SIP.js uses a **SessionDescriptionHandler** pattern for managing WebRTC media:

1. **SessionDescriptionHandler** (`samples/SIP.js/src/platform/web/session-description-handler/session-description-handler.ts`)
   - Manages RTCPeerConnection
   - Handles SDP offer/answer exchange
   - Controls local and remote media streams

2. **MediaStreamFactory** (`samples/SIP.js/src/platform/web/session-description-handler/media-stream-factory.ts`)
   - Type: `(constraints: MediaStreamConstraints) => Promise<MediaStream>`
   - Called by SessionDescriptionHandler when media is needed
   - Default implementation calls `navigator.mediaDevices.getUserMedia()`

3. **getLocalMediaStream() Flow**:
   ```typescript
   protected getLocalMediaStream(options?: SessionDescriptionHandlerOptions): Promise<void> {
     // ... constraint handling ...
     return this.mediaStreamFactory(constraints, this, options)
       .then((mediaStream) => this.setLocalMediaStream(mediaStream));
   }
   ```

### Why Default Approach Fails
The default `MediaStreamFactory` always creates a new stream:
```typescript
export function defaultMediaStreamFactory(): MediaStreamFactory {
  return (constraints: MediaStreamConstraints): Promise<MediaStream> => {
    return navigator.mediaDevices.getUserMedia(constraints);
  };
}
```

This means:
- Custom AudioManager streams are ignored
- Each call creates a new getUserMedia request
- Cannot reuse pre-configured audio streams
- Cannot apply custom audio processing before transmission

## Solution: Custom SessionDescriptionHandlerFactory

### Implementation Pattern

#### Step 1: Create Custom MediaStreamFactory
```typescript
function createCustomMediaStreamFactory(audioManager: AudioManager) {
  return (constraints: MediaStreamConstraints): Promise<MediaStream> => {
    // Return custom stream if available
    const inputStream = audioManager.getInputStream();
    if (inputStream && inputStream.getTracks().length > 0) {
      return Promise.resolve(inputStream);
    }
    
    // Fallback to default behavior
    return navigator.mediaDevices.getUserMedia(constraints);
  };
}
```

#### Step 2: Configure UserAgent with Custom Factory
```typescript
import { 
  SessionDescriptionHandler, 
  defaultPeerConnectionConfiguration,
  SessionDescriptionHandlerConfiguration 
} from 'sip.js/lib/platform/web/session-description-handler';

const customMediaStreamFactory = createCustomMediaStreamFactory(audioManager);

const userAgent = new UserAgent({
  sessionDescriptionHandlerFactory: (session, options) => {
    const iceGatheringTimeout = options?.iceGatheringTimeout !== undefined ? options.iceGatheringTimeout : 5000;
    const sessionDescriptionHandlerConfiguration: SessionDescriptionHandlerConfiguration = {
      iceGatheringTimeout,
      peerConnectionConfiguration: {
        ...defaultPeerConnectionConfiguration(),
        ...options?.peerConnectionConfiguration
      }
    };
    
    return new SessionDescriptionHandler(
      session.userAgent.getLogger('sip.SessionDescriptionHandler'),
      customMediaStreamFactory,
      sessionDescriptionHandlerConfiguration
    );
  }
});
```

### Key Points

1. **SessionDescriptionHandlerFactory Signature**:
   ```typescript
   (session: Session, options?: SessionDescriptionHandlerFactoryOptions) 
     => SessionDescriptionHandler
   ```

2. **SessionDescriptionHandler Constructor**:
   ```typescript
   constructor(
     logger: Logger,
     mediaStreamFactory: MediaStreamFactory,  // <-- Custom factory injected here
     sessionDescriptionHandlerConfiguration?: SessionDescriptionHandlerConfiguration
   )
   ```
   
   Where `SessionDescriptionHandlerConfiguration` is:
   ```typescript
   interface SessionDescriptionHandlerConfiguration {
     iceGatheringTimeout?: number;
     peerConnectionConfiguration?: RTCConfiguration;
   }
   ```

3. **MediaStreamFactory is Called**:
   - When creating initial offer (outgoing call)
   - When creating answer (incoming call)
   - When media constraints change (e.g., adding video)

## Critical Implementation Details

### DO NOT Try These Approaches (They Don't Work)

❌ **Setting stream in InviterOptions**:
```typescript
// This does NOT work
const inviterOptions = {
  sessionDescriptionHandlerOptions: {
    constraints: false,
    stream: customStream  // Ignored by SIP.js
  }
};
```

❌ **Modifying peer connection after creation**:
```typescript
// This is too late - tracks already added
session.sessionDescriptionHandler.peerConnection.getSenders()...
```

❌ **Using sessionDescriptionHandlerModifiers**:
```typescript
// Modifiers only change SDP, not the media stream source
sessionDescriptionHandlerModifiers: [(sdp) => { ... }]
```

### DO Use This Approach (Correct)

✅ **Custom SessionDescriptionHandlerFactory with Proper Configuration**:
- Import types from sip.js library properly
- Provides custom MediaStreamFactory at UserAgent initialization
- Factory is called before peer connection is created
- Ensures custom stream is used from the start
- Must pass proper `SessionDescriptionHandlerConfiguration` object as third parameter
- Configuration must include `peerConnectionConfiguration` for codec negotiation
- Configuration must include `iceGatheringTimeout` for ICE gathering control
- Works for both outgoing and incoming calls

**Why the third parameter matters**:
The third parameter to `SessionDescriptionHandler` constructor is `SessionDescriptionHandlerConfiguration`, NOT the raw `options` from the factory. This configuration object contains:
- `peerConnectionConfiguration`: RTCConfiguration for codec preferences, ICE servers, etc.
- `iceGatheringTimeout`: Timeout for ICE gathering completion

If you pass the wrong object (like `SessionDescriptionHandlerFactoryOptions` directly), the peer connection will be created with default/undefined configuration, causing codec negotiation failures with servers like FreeSWITCH.

## Audio Flow Diagram

```
Correct Flow with Custom Factory:
┌─────────────────────────────────────────────────────────────┐
│ 1. AudioManager.initialize()                                 │
│    └─> getUserMedia() → inputStream                          │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. UserAgent initialization                                  │
│    └─> sessionDescriptionHandlerFactory configured           │
│        └─> customMediaStreamFactory references AudioManager  │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. makeCall() invoked                                        │
│    └─> new Inviter() created                                 │
│        └─> SessionDescriptionHandler created via factory     │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. SessionDescriptionHandler.getDescription()                │
│    └─> getLocalMediaStream()                                 │
│        └─> mediaStreamFactory(constraints) called            │
│            └─> Returns AudioManager.inputStream ✅           │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. setLocalMediaStream(inputStream)                          │
│    └─> peerConnection.addTrack(track, stream)                │
│        └─> Audio tracks sent to remote peer ✅               │
└─────────────────────────────────────────────────────────────┘
```

## Remote Audio Handling

### Receiving Remote Audio
Remote audio is handled separately through peer connection events:

```typescript
private setupRemoteAudio(session: Session): void {
  const peerConnection = session.sessionDescriptionHandler.peerConnection;
  const remoteStream = new MediaStream();
  
  peerConnection.getReceivers().forEach((receiver) => {
    if (receiver.track && receiver.track.kind === 'audio') {
      remoteStream.addTrack(receiver.track);
    }
  });
  
  // Play through AudioContext or HTML audio element
  audioManager.connectRemoteAudio(remoteStream);
}
```

### Track Event Listener
For cases where tracks arrive after initial setup:
```typescript
peerConnection.addEventListener('track', (event) => {
  if (event.track.kind === 'audio') {
    const stream = new MediaStream([event.track]);
    audioManager.connectRemoteAudio(stream);
  }
});
```

## Common Pitfalls

### 1. Timing Issues
❌ **Problem**: Creating custom factory after UserAgent initialization
✅ **Solution**: Configure factory during UserAgent construction

### 2. Stream Lifecycle
❌ **Problem**: Stopping input stream tracks while call is active
✅ **Solution**: Keep input stream alive for entire call duration

### 3. Browser Permissions
❌ **Problem**: Not requesting microphone permission before UserAgent init
✅ **Solution**: Initialize AudioManager (which gets permission) before UserAgent

### 4. Multiple Calls
❌ **Problem**: Factory returns different streams for different calls
✅ **Solution**: Factory should consistently return the same stream from AudioManager

### 5. **CRITICAL: Wrong Configuration Object (Codec Negotiation Failure)**
❌ **Problem**: Passing `SessionDescriptionHandlerFactoryOptions` directly as third parameter
```typescript
sessionDescriptionHandlerFactory: (session, options) => {
  return new SessionDescriptionHandler(
    session.userAgent.getLogger('sip.SessionDescriptionHandler'),
    customMediaStreamFactory,
    options
  );
}
```

✅ **Solution**: Build proper `SessionDescriptionHandlerConfiguration` object
```typescript
import { 
  SessionDescriptionHandler, 
  defaultPeerConnectionConfiguration,
  SessionDescriptionHandlerConfiguration 
} from 'sip.js/lib/platform/web/session-description-handler';

sessionDescriptionHandlerFactory: (session, options) => {
  const iceGatheringTimeout = options?.iceGatheringTimeout !== undefined ? options.iceGatheringTimeout : 5000;
  const sessionDescriptionHandlerConfiguration: SessionDescriptionHandlerConfiguration = {
    iceGatheringTimeout,
    peerConnectionConfiguration: {
      ...defaultPeerConnectionConfiguration(),
      ...options?.peerConnectionConfiguration
    }
  };
  
  return new SessionDescriptionHandler(
    session.userAgent.getLogger('sip.SessionDescriptionHandler'),
    customMediaStreamFactory,
    sessionDescriptionHandlerConfiguration
  );
}
```

**Why this matters**:
- `SessionDescriptionHandlerFactoryOptions` contains factory-level options
- `SessionDescriptionHandlerConfiguration` contains peer connection configuration
- Without proper `peerConnectionConfiguration`, the RTCPeerConnection is created with undefined/default settings
- This causes codec negotiation failures with SIP servers like FreeSWITCH
- Symptoms: "Cannot negotiate codec" errors, no audio transmission, SDP negotiation failures

## Testing Checklist

- [ ] Microphone permission requested and granted
- [ ] AudioManager.getInputStream() returns valid MediaStream
- [ ] Input stream has at least one audio track
- [ ] Audio track is enabled (track.enabled === true)
- [ ] Custom MediaStreamFactory logs show it's being called
- [ ] Factory returns AudioManager's stream (not creating new one)
- [ ] Peer connection getSenders() shows audio track
- [ ] Server recording contains audio
- [ ] Remote party can hear audio

## References

### SIP.js Source Files
- `src/platform/web/session-description-handler/session-description-handler.ts` - Main handler
- `src/platform/web/session-description-handler/media-stream-factory.ts` - Factory type
- `src/platform/web/session-description-handler/media-stream-factory-default.ts` - Default implementation
- `src/platform/web/session-description-handler/session-description-handler-factory-default.ts` - Factory creation

### Key Methods
- `SessionDescriptionHandler.getLocalMediaStream()` - Calls MediaStreamFactory
- `SessionDescriptionHandler.setLocalMediaStream()` - Adds tracks to peer connection
- `RTCPeerConnection.addTrack()` - Adds track to peer connection
- `RTCPeerConnection.getSenders()` - Gets RTP senders for verification

## Implementation Files in Our SDK

- `src/audio-manager.ts` - Manages input/output streams and AudioContext
- `src/custom-media-stream-factory.ts` - Custom factory implementation
- `src/call-sdk.ts` - UserAgent initialization with custom factory
- `src/call-manager.ts` - Remote audio setup and cleanup

## Conclusion

The ONLY correct way to use custom audio streams with SIP.js is through a custom SessionDescriptionHandlerFactory that provides a custom MediaStreamFactory. Any other approach will fail because SIP.js creates the peer connection and adds tracks before you have a chance to modify them.

This pattern is not well-documented in SIP.js but is the intended extension point for custom media handling.