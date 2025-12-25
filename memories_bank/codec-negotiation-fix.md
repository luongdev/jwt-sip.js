# Codec Negotiation Fix - FreeSWITCH Compatibility

## Problem Summary

After implementing custom audio stream management, FreeSWITCH could not negotiate codecs with the client, resulting in failed calls and no audio transmission.

## Root Cause

The `SessionDescriptionHandler` constructor was being called with the wrong type of configuration object:

### What Was Wrong

```typescript
sessionDescriptionHandlerFactory: (session, options) => {
  return new SessionDescriptionHandler(
    session.userAgent.getLogger('sip.SessionDescriptionHandler'),
    customMediaStreamFactory,
    options  // ❌ WRONG: This is SessionDescriptionHandlerFactoryOptions
  );
}
```

The third parameter was passing `SessionDescriptionHandlerFactoryOptions` directly, but the constructor expects `SessionDescriptionHandlerConfiguration`.

### Type Mismatch

**SessionDescriptionHandlerFactoryOptions** (what we were passing):
```typescript
interface SessionDescriptionHandlerFactoryOptions {
  peerConnectionConfiguration?: RTCConfiguration;
  iceGatheringTimeout?: number;
  // ... other factory-level options
}
```

**SessionDescriptionHandlerConfiguration** (what the constructor expects):
```typescript
interface SessionDescriptionHandlerConfiguration {
  iceGatheringTimeout?: number;
  peerConnectionConfiguration?: RTCConfiguration;
}
```

While these look similar, passing the factory options directly meant:
1. The peer connection configuration was not properly extracted and merged with defaults
2. The RTCPeerConnection was created with undefined/incomplete configuration
3. Codec preferences and ICE server settings were missing
4. FreeSWITCH couldn't negotiate compatible codecs

## The Fix

Build a proper `SessionDescriptionHandlerConfiguration` object before passing it to the constructor:

```typescript
sessionDescriptionHandlerFactory: (session, options) => {
  const SessionDescriptionHandler = window.SIP.Web.SessionDescriptionHandler;
  const defaultPeerConnectionConfiguration = window.SIP.Web.defaultPeerConnectionConfiguration;
  
  // ICE gathering timeout - allow 0 to disable, default to 5000ms
  const iceGatheringTimeout = options?.iceGatheringTimeout !== undefined 
    ? options.iceGatheringTimeout 
    : 5000;
  
  // Build proper SessionDescriptionHandlerConfiguration
  const sessionDescriptionHandlerConfiguration = {
    iceGatheringTimeout,
    peerConnectionConfiguration: {
      ...defaultPeerConnectionConfiguration(),  // ✅ Merge with defaults
      ...options?.peerConnectionConfiguration   // ✅ Apply custom overrides
    }
  };
  
  return new SessionDescriptionHandler(
    session.userAgent.getLogger('sip.SessionDescriptionHandler'),
    customMediaStreamFactory,
    sessionDescriptionHandlerConfiguration  // ✅ CORRECT: Proper configuration object
  );
}
```

## Why This Matters

1. **Default Peer Connection Configuration**: The `defaultPeerConnectionConfiguration()` function provides essential WebRTC settings including:
   - Codec preferences (PCMU, PCMA, Opus, etc.)
   - ICE server configuration
   - Bundle policy
   - RTCP mux policy
   - Other WebRTC parameters

2. **Codec Negotiation**: Without proper peer connection configuration:
   - The SDP offer/answer exchange lacks proper codec information
   - FreeSWITCH cannot find compatible codecs
   - Calls fail with "cannot negotiate codec" errors

3. **Custom Audio Streams Still Work**: The fix maintains the custom MediaStreamFactory while ensuring proper WebRTC configuration.

## Testing Checklist

After applying this fix, verify:

- [ ] Calls connect successfully to FreeSWITCH
- [ ] No "cannot negotiate codec" errors in console
- [ ] Audio is transmitted (check FreeSWITCH recordings)
- [ ] Audio is received (remote party can hear)
- [ ] Custom audio stream from AudioManager is used
- [ ] SDP offer contains proper codec list
- [ ] ICE candidates are gathered correctly

## Files Modified

1. **src/call-sdk.ts**: Fixed `initializeUserAgent()` method
2. **memories_bank/sipjs-custom-audio-streams.md**: Updated documentation with correct pattern

## Key Takeaway

When implementing custom SessionDescriptionHandlerFactory in SIP.js:
- ✅ DO build a proper `SessionDescriptionHandlerConfiguration` object
- ✅ DO merge with `defaultPeerConnectionConfiguration()`
- ✅ DO pass the configuration object as the third parameter
- ❌ DON'T pass factory options directly to the constructor
- ❌ DON'T skip the default peer connection configuration

This ensures both custom audio stream management AND proper WebRTC/codec negotiation work together correctly.
