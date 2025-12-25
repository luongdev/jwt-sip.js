# SIP.js SDK Examples

This directory contains example applications demonstrating various features of the SIP.js SDK.

## Examples

### 1. Full Demo (`full-demo.html`)
**Complete demonstration of all SDK features**

Features:
- ✅ SDK initialization and configuration
- ✅ Registration with JWT authentication
- ✅ Outbound calling with options (DID, trace)
- ✅ Call control (hangup, hold, unhold, mute, unmute)
- ✅ Blind transfer
- ✅ Audio volume controls
- ✅ Real-time event logging
- ✅ Call duration timer
- ✅ Incoming call notification (UI ready)
- ✅ Beautiful responsive UI

**Usage:**
```bash
npm run dev
# Open http://localhost:3000/examples/full-demo.html
```

### 2. Config Test (`config-test.html`)
**Test SDK configuration and validation**

Features:
- Configuration input form
- Validation testing
- Error display

### 3. SDK Init (`sdk-init.html`)
**Test SDK initialization and singleton pattern**

Features:
- Multiple getInstance() calls
- Singleton verification
- State display

### 4. Registration Test (`registration-test.html`)
**Test registration functionality**

Features:
- Register/unregister
- Token updates
- Registration events

### 5. Call Test (`call-test.html`)
**Test call creation and management**

Features:
- Make calls with custom Call-ID
- Header options (DID, trace, business vars)
- Call state tracking

### 6. Events Test (`events-test.html`)
**Test event system**

Features:
- Event subscription
- Real-time event monitoring
- Event log display

### 7. Call Operations (`call-operations.html`)
**Test call control operations**

Features:
- Hangup (BYE/CANCEL)
- Hold/unhold
- Call state management

## Running Examples

### Development Server
```bash
# Using npm
npm run dev

# Using Node.js
node serve-examples.js
```

Then open `http://localhost:3000/examples/<example-name>.html`

### Building SDK
Before running examples, build the SDK:
```bash
npm run build
```

This creates `dist/index.es.js` and `dist/index.umd.js`

## Configuration

All examples require SIP server configuration:

```javascript
{
  serverUrl: 'wss://your-sip-server.com',
  appId: 'your-app-id',
  secret: 'your-secret',
  logLevel: 'warn' // 'debug' | 'info' | 'warn' | 'error'
}
```

## Registration

Register with SIP server using JWT:

```javascript
await sdk.register(
  '1001',              // extension
  'your-domain.com',   // domain
  'your-jwt-token'     // JWT token
);
```

## Making Calls

```javascript
await sdk.makeCall('sip:1002@your-domain.com', {
  callId: 'custom-call-id',  // optional
  did: '+1234567890',         // optional
  trace: true,                // optional
  businessVars: {             // optional
    key1: 'value1',
    key2: 'value2'
  }
});
```

## Call Control

```javascript
// Hangup
await sdk.hangup();

// Hold
await sdk.hold();

// Unhold
await sdk.unhold();

// Mute
await sdk.mute();

// Unmute
await sdk.unmute();

// Blind Transfer
await sdk.blindTransfer('sip:1003@your-domain.com');
```

## Audio Control

```javascript
// Set input volume (0-1)
sdk.setInputVolume(0.8);

// Set output volume (0-1)
sdk.setOutputVolume(1.0);

// Get volumes
const inputVol = sdk.getInputVolume();
const outputVol = sdk.getOutputVolume();

// Check audio status
const hasInput = sdk.hasValidInputStream();
const tracks = sdk.getInputStreamTracks();
```

## Event Handling

```javascript
// Registration events
sdk.on('registered', (data) => console.log('Registered', data));
sdk.on('unregistered', (data) => console.log('Unregistered', data));

// Call events
sdk.on('callCreated', (data) => console.log('Call created', data));
sdk.on('callRinging', (data) => console.log('Ringing', data));
sdk.on('callAnswered', (data) => console.log('Answered', data));
sdk.on('callEnded', (data) => console.log('Ended', data));
sdk.on('callFailed', (data) => console.log('Failed', data));

// Call operation events
sdk.on('callHeld', (data) => console.log('Held', data));
sdk.on('callResumed', (data) => console.log('Resumed', data));
sdk.on('callMuted', (data) => console.log('Muted', data));
sdk.on('callUnmuted', (data) => console.log('Unmuted', data));

// Transfer events
sdk.on('transferInitiated', (data) => console.log('Transfer initiated', data));
sdk.on('transferSucceeded', (data) => console.log('Transfer succeeded', data));
sdk.on('transferFailed', (data) => console.log('Transfer failed', data));

// Audio events
sdk.on('audioInputFailed', (data) => console.log('Audio input failed', data));
sdk.on('audioContextFailed', (data) => console.log('Audio context failed', data));
```

## Error Handling

```javascript
try {
  await sdk.makeCall('invalid-uri');
} catch (error) {
  if (error.code === 'INVALID_URI') {
    console.error('Invalid URI:', error.message);
  }
}
```

## Browser Requirements

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

Required APIs:
- ES Modules
- WebRTC
- Web Audio API
- WebSocket
- getUserMedia

## Troubleshooting

### SDK not initializing
- Check server URL format (must be wss://)
- Verify App ID and Secret
- Check browser console for errors

### No audio
- Grant microphone permissions
- Check audio device settings
- Verify AudioContext is not suspended
- Check volume levels

### Registration failing
- Verify JWT token is valid
- Check extension and domain
- Ensure server is reachable
- Check network connectivity

### Calls not connecting
- Verify registration is successful
- Check target URI format
- Ensure SIP server is configured correctly
- Check firewall/NAT settings

## Support

For issues and questions:
- Check memory bank documentation in `memories_bank/`
- Review requirements in `.kiro/specs/sipjs-sdk/requirements.md`
- Check design document in `.kiro/specs/sipjs-sdk/design.md`

## License

See LICENSE file in project root.
