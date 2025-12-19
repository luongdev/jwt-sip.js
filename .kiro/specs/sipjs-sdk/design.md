# Design Document

## Overview

SDK này là một TypeScript wrapper cho SIP.js, cung cấp API đơn giản và type-safe cho việc thực hiện các tác vụ VoIP cơ bản trong browser. SDK được thiết kế theo singleton pattern, hỗ trợ JWT authentication, và cung cấp event-driven architecture kết hợp với Promise-based API.

Mục tiêu chính:
- Đơn giản hóa việc sử dụng SIP.js cho các use cases phổ biến
- Cung cấp type safety đầy đủ với TypeScript
- Hỗ trợ single call policy (chỉ 1 cuộc gọi tại một thời điểm)
- Kiến trúc mở rộng cho status management và gadget integration
- Build với Vite để tối ưu cho browser environment

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Application Layer                     │
│              (Consumer của SDK)                          │
└────────────────────┬────────────────────────────────────┘
                     │
                     │ SDK Public API
                     ▼
┌─────────────────────────────────────────────────────────┐
│                   CallSDK (Singleton)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │   Config     │  │    Event     │  │    State     │  │
│  │   Manager    │  │   Emitter    │  │   Manager    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Registration │  │     Call     │  │   Logger     │  │
│  │   Manager    │  │   Manager    │  │              │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└────────────────────┬────────────────────────────────────┘
                     │
                     │ SIP.js API
                     ▼
┌─────────────────────────────────────────────────────────┐
│                      SIP.js Library                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  UserAgent   │  │  Registerer  │  │   Inviter    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└────────────────────┬────────────────────────────────────┘
                     │
                     │ WebSocket
                     ▼
┌─────────────────────────────────────────────────────────┐
│                      SIP Server                          │
└─────────────────────────────────────────────────────────┘
```

### Design Patterns

1. **Singleton Pattern**: SDK instance duy nhất trong toàn bộ application
2. **Event Emitter Pattern**: Sử dụng EventEmitter để phát các events về call state changes
3. **State Machine Pattern**: Quản lý call states (created, ringing, answered, held, ended)
4. **Strategy Pattern**: Extensibility cho status observers và plugins
5. **Facade Pattern**: SDK che giấu complexity của SIP.js

## Components and Interfaces

### 1. CallSDK (Main Class)

Singleton class chính, entry point của SDK.

```typescript
interface CallSDKConfig {
  serverUrl: string;
  appId: string;
  secret: string;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
}

interface MakeCallOptions {
  callId?: string;
  did?: string;
  trace?: boolean;
  businessVars?: Record<string, string>;
}

class CallSDK {
  private static instance: CallSDK | null = null;
  
  static getInstance(config?: CallSDKConfig): CallSDK;
  
  register(extension: string, domain: string, token: string): Promise<void>;
  updateToken(token: string): void;
  
  makeCall(targetUri: string, options?: MakeCallOptions): Promise<CallSession>;
  hangup(): Promise<void>;
  
  hold(): Promise<void>;
  unhold(): Promise<void>;
  
  mute(): Promise<void>;
  unmute(): Promise<void>;
  
  blindTransfer(targetUri: string): Promise<void>;
  
  dispose(): Promise<void>;
  
  on(event: string, handler: Function): void;
  off(event: string, handler: Function): void;
  
  getState(): SdkState;
  getCurrentCall(): CallSession | null;
}
```

### 2. ConfigManager

Quản lý configuration và validation.

```typescript
interface ConfigManager {
  validate(config: CallSDKConfig): ValidationResult;
  getConfig(): CallSDKConfig;
  updateConfig(partial: Partial<CallSDKConfig>): void;
}
```

### 3. RegistrationManager

Quản lý registration lifecycle với SIP server. JWT token chứa tất cả thông tin cần thiết cho registration (username, domain, display name, expiry).

```typescript
interface RegistrationManager {
  register(extension: string, domain: string, token: string): Promise<void>;
  unregister(): Promise<void>;
  updateToken(token: string): void;
  isRegistered(): boolean;
  getRegistrationState(): RegistrationState;
}

enum RegistrationState {
  Unregistered = 'unregistered',
  Registering = 'registering',
  Registered = 'registered',
  Failed = 'failed'
}

// JWT payload structure (decoded from token)
interface JwtPayload {
  exp: number;        // expiry timestamp
  iat: number;        // issued at timestamp
  [key: string]: any; // additional claims for server validation
}
```

### 4. CallManager

Quản lý call lifecycle và operations.

```typescript
interface CallManager {
  makeCall(targetUri: string, options: MakeCallOptions): Promise<CallSession>;
  hangup(): Promise<void>;
  hold(): Promise<void>;
  unhold(): Promise<void>;
  mute(): Promise<void>;
  unmute(): Promise<void>;
  blindTransfer(targetUri: string): Promise<void>;
  
  getCurrentCall(): CallSession | null;
  handleIncomingCall(invitation: Invitation): void;
  
  // Call-ID management
  private generateCallId(): string;
  private validateCallId(callId: string): boolean;
}

interface CallSession {
  callId: string;
  targetUri: string;
  state: CallState;
  direction: 'inbound' | 'outbound';
  startTime?: number;
  answerTime?: number;
  endTime?: number;
  isMuted: boolean;
  isHeld: boolean;
}

enum CallState {
  Created = 'created',
  Ringing = 'ringing',
  Answered = 'answered',
  Held = 'held',
  Ended = 'ended',
  Failed = 'failed'
}
```

### 5. StateManager

Quản lý global state của SDK.

```typescript
interface StateManager {
  getState(): SdkState;
  setState(state: Partial<SdkState>): void;
  canMakeCall(): boolean;
  canReceiveCall(): boolean;
}

interface SdkState {
  isInitialized: boolean;
  isRegistered: boolean;
  currentCall: CallSession | null;
  registrationState: RegistrationState;
}
```

### 6. EventEmitter

Quản lý events và listeners.

```typescript
type EventHandler = (...args: any[]) => void;

interface EventEmitter {
  on(event: string, handler: EventHandler): void;
  off(event: string, handler: EventHandler): void;
  emit(event: string, ...args: any[]): void;
  removeAllListeners(event?: string): void;
}
```

### 7. Logger

Wrapper cho logging, tích hợp với SIP.js logger.

```typescript
interface Logger {
  debug(message: string, context?: any): void;
  info(message: string, context?: any): void;
  warn(message: string, context?: any): void;
  error(message: string, context?: any): void;
  setLevel(level: LogLevel): void;
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error';
```

## Data Models

### SIP Message Headers

```typescript
interface SipHeaders {
  'X-Token'?: string;
  'X-DID'?: string;
  'X-TS'?: string;
  [key: string]: string | undefined;
}
```

### Call Events

```typescript
interface BaseCallEvent {
  callId: string;
  timestamp: number;
  getHeader(name: string): string | undefined;
}

interface CallCreatedEvent extends BaseCallEvent {
  targetUri: string;
  direction: 'outbound';
}

interface CallRingingEvent extends BaseCallEvent {
  statusCode: 180;
}

interface CallAnsweredEvent extends BaseCallEvent {
  remoteMediaStream?: MediaStream;
}

interface CallEndedEvent extends BaseCallEvent {
  duration: number;
  reason: 'normal' | 'cancelled' | 'rejected' | 'error';
}

interface CallFailedEvent extends BaseCallEvent {
  statusCode?: number;
  reason: string;
  message?: string;
}

interface CallHeldEvent extends BaseCallEvent {
}

interface CallResumedEvent extends BaseCallEvent {
}

interface CallMutedEvent extends BaseCallEvent {
}

interface CallUnmutedEvent extends BaseCallEvent {
}
```

### Registration Events

```typescript
interface RegisteredEvent {
  timestamp: number;
  expires: number;
}

interface RegistrationForbiddenEvent {
  statusCode: 403;
  reason: string;
  timestamp: number;
}

interface RegistrationFailedEvent {
  statusCode: number;
  reason: string;
  timestamp: number;
}
```

### Transfer Events

```typescript
interface TransferInitiatedEvent extends BaseCallEvent {
  targetUri: string;
}

interface TransferSucceededEvent extends BaseCallEvent {
}

interface TransferFailedEvent extends BaseCallEvent {
  reason: string;
  statusCode?: number;
}
```

## Correctness Properties


*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Singleton instance consistency
*For any* number of initialization calls with any configuration, getInstance should return the same instance reference
**Validates: Requirements 1.6**

### Property 2: Configuration validation
*For any* configuration missing required parameters (serverUrl, appId, secret), initialization should reject with a descriptive error
**Validates: Requirements 1.7**

### Property 3: OAuth2 parameter storage
*For any* appId and secret provided in configuration, they should be retrievable from the SDK after initialization
**Validates: Requirements 1.4**

### Property 4: Registration parameters
*For any* extension, domain, and token provided to register(), the REGISTER request should use extension@domain as the SIP URI and include the token in X-Token header
**Validates: Requirements 2.1**

### Property 5: Token update propagation
*For any* new JWT token, calling updateToken should update the extraHeaders for subsequent re-registration
**Validates: Requirements 2.7**

### Property 6: Registration error code mapping
*For any* non-403 registration error code, the SDK should emit registrationFailed event with that status code
**Validates: Requirements 2.4**

### Property 7: Call ID handling
*For any* provided callId in makeCall options, the INVITE request should use that exact callId through InviterOptions.params.callId
**Validates: Requirements 3.3**

### Property 8: Call ID generation uniqueness
*For any* two makeCall invocations without callId, the generated Call-IDs should be unique UUID v7 values
**Validates: Requirements 3.4**

### Property 9: DID header inclusion
*For any* did value in makeCall options, the INVITE request should include X-DID header with that value
**Validates: Requirements 3.5**

### Property 10: Trace timestamp header
*For any* makeCall with trace=true, the INVITE request should include X-TS header with a valid timestamp in milliseconds
**Validates: Requirements 3.6**

### Property 11: Audio-only constraints
*For any* call initiated, the session should be configured with constraints {audio: true, video: false}
**Validates: Requirements 3.7**

### Property 12: Extra headers inclusion
*For any* extra headers provided in makeCall options, they should all appear in the INVITE request
**Validates: Requirements 3.8**

### Property 13: Invalid URI rejection
*For any* invalid target URI format, makeCall should reject with an error indicating invalid URI
**Validates: Requirements 3.2**

### Property 14: Call created event emission
*For any* successful INVITE, the SDK should emit callCreated event with correct callId and targetUri
**Validates: Requirements 4.1**

### Property 15: Call duration calculation
*For any* call that ends normally, the callEnded event should include duration equal to (endTime - answerTime)
**Validates: Requirements 4.4**

### Property 16: Error code to reason mapping
*For any* call failure with 4xx, 5xx, or 6xx response, callFailed event should include the status code and error details
**Validates: Requirements 4.5, 14.7**

### Property 17: Call event header access
*For any* call event emitted, calling getHeader(name) should return the corresponding SIP header value from the underlying message
**Validates: Requirements 4.6**

### Property 18: Hold SDP direction
*For any* active call, calling hold should send re-INVITE with sendonly SDP direction
**Validates: Requirements 5.1**

### Property 19: Hold state transition
*For any* successful hold operation, the call state should transition to "held" and callHeld event should be emitted
**Validates: Requirements 5.2**

### Property 20: Hold precondition validation
*For any* call not in "answered" state, calling hold should reject with an error
**Validates: Requirements 5.4**

### Property 21: Unhold SDP direction
*For any* held call, calling unhold should send re-INVITE with sendrecv SDP direction
**Validates: Requirements 6.1**

### Property 22: Unhold state transition
*For any* successful unhold operation, the call state should transition to "answered" and callResumed event should be emitted
**Validates: Requirements 6.2**

### Property 23: Unhold precondition validation
*For any* call not in "held" state, calling unhold should reject with an error
**Validates: Requirements 6.4**

### Property 24: Mute audio track control
*For any* active call, calling mute should disable the local audio track without sending SIP signaling
**Validates: Requirements 7.1**

### Property 25: Mute state tracking
*For any* successful mute operation, isMuted should be true and callMuted event should be emitted
**Validates: Requirements 7.2**

### Property 26: Unmute audio track control
*For any* muted call, calling unmute should enable the local audio track
**Validates: Requirements 7.3**

### Property 27: Unmute state tracking
*For any* successful unmute operation, isMuted should be false and callUnmuted event should be emitted
**Validates: Requirements 7.4**

### Property 28: Mute/unmute precondition validation
*For any* call not in active state, calling mute or unmute should reject with an error
**Validates: Requirements 7.5**

### Property 29: Blind transfer REFER request
*For any* valid target URI, calling blindTransfer should send REFER request with Refer-To header containing that URI
**Validates: Requirements 8.1**

### Property 30: Transfer error handling
*For any* NOTIFY with 4xx, 5xx, or 6xx response, transferFailed event should be emitted with the failure reason
**Validates: Requirements 8.4**

### Property 31: Transfer invalid URI rejection
*For any* invalid target URI, blindTransfer should reject with an error
**Validates: Requirements 8.5**

### Property 32: Transfer precondition validation
*For any* call not in active state, calling blindTransfer should reject with an error
**Validates: Requirements 8.6**

### Property 33: Hangup BYE request
*For any* active call, calling hangup should send BYE request to terminate the session
**Validates: Requirements 9.1**

### Property 34: Hangup CANCEL request
*For any* ringing outgoing call, calling hangup should send CANCEL request
**Validates: Requirements 9.2**

### Property 35: Hangup event emission
*For any* successful session termination, callEnded event should be emitted with termination details
**Validates: Requirements 9.3**

### Property 36: Auto-rejecall autoson header busy
*For any* incoming INVITE when a call is in "answered", "ringing", or "created" state, the SDK should send 486 l in progress"
**Validates: Requirements 10.4**

### Property 39: Log level configuration
*For any* log level specified in configuration, the SIP.js logger should be configured with that level
**Validates: Requirements 11.1**

### Property 40: Event subscription extensibility
*For any* external component, it should be able to subscribe to SDK events and receive event notifications
**Validates: Requirements 12.4**

### Property 41: Event type definitions
*For any* event emitted by the SDK, there should be a corresponding TypeScript type definition
**Validates: Requirements 13.3**

### Property 42: Return type specificity
*For any* SDK method that returns a value, the return type should not be 'any'
**Validates: Requirements 13.4**

### Property 43: Dispose call termination
*For any* active call when dispose is called, the call should be terminated
**Validates: Requirements 15.1**

### Property 44: Dispose unregistration
*For any* registered SDK instance, calling dispose should unregister from the SIP server
**Validates: Requirements 15.2**

### Property 45: Dispose UserAgent cleanup
*For any* SDK instance, calling dispose should stop the UserAgent and close WebSocket connections
**Validates: Requirements 15.3**

### Property 46: Dispose event listener cleanup
*For any* event listeners registered before dispose, they should be cleared after dispose completes
**Validates: Requirements 15.4**

### Property 47: Dispose singleton reset
*For any* SDK instance after dispose, calling getInstance should create a new instance with different reference
**Validates: Requirements 15.5**

### Property 48: Post-dispose operation rejection
*For any* SDK method called after dispose, the operation should reject with an error indicating the SDK has been disposed
**Validates: Requirements 15.7**

## Error Handling

### Error Categories

1. **Configuration Errors**
   - Missing required parameters
   - Invalid server URL format
   - Invalid timeout values
   - Thrown during initialization

2. **Registration Errors**
   - 403 Forbidden → registrationForbidden event
   - Other 4xx/5xx → registrationFailed event
   - Network errors → registrationFailed event
   - Authentication failures → authenticationFailed event

3. **Call Setup Errors**
   - Invalid URI format → reject makeCall promise
   - Call already active → reject makeCall promise
   - 486 Busy Here → callFailed event with reason "busy"
   - 487 Request Terminated → callFailed event with reason "cancelled"
   - 503 Service Unavailable → callFailed event with reason "service_unavailable"
   - 408 Request Timeout → callFailed event with reason "timeout"
   - 480 Temporarily Unavailable → callFailed event with reason "unavailable"
   - Other 4xx/5xx/6xx → callFailed event with status code

4. **Call Operation Errors**
   - Hold/unhold on wrong state → reject promise
   - Mute/unmute on inactive call → reject promise
   - Transfer on inactive call → reject promise
   - Hangup with no active call → reject promise
   - Transfer with invalid URI → reject promise

5. **State Errors**
   - Operations after dispose → reject with "SDK disposed" error
   - Operations before initialization → reject with "SDK not initialized" error

### Error Response Format

```typescript
interface SdkError {
  code: string;
  message: string;
  details?: any;
  timestamp: number;
}

enum ErrorCode {
  INVALID_CONFIG = 'INVALID_CONFIG',
  INVALID_URI = 'INVALID_URI',
  INVALID_STATE = 'INVALID_STATE',
  CALL_IN_PROGRESS = 'CALL_IN_PROGRESS',
  NO_ACTIVE_CALL = 'NO_ACTIVE_CALL',
  REGISTRATION_FAILED = 'REGISTRATION_FAILED',
  CALL_FAILED = 'CALL_FAILED',
  OPERATION_FAILED = 'OPERATION_FAILED',
  SDK_DISPOSED = 'SDK_DISPOSED',
  SDK_NOT_INITIALIZED = 'SDK_NOT_INITIALIZED'
}
```

## Testing Strategy

### Unit Testing

Unit tests will cover:
- Configuration validation logic
- URI parsing and validation
- State machine transitions
- Event emission logic
- Error handling paths
- Singleton pattern enforcement

Test framework: Vitest (fast, Vite-native)

### Property-Based Testing

Property-based tests will verify universal properties using fast-check library. Each property test will run minimum 100 iterations.

Key properties to test:
- Singleton consistency across multiple initializations
- Configuration parameter propagation
- Call ID uniqueness generation
- Header inclusion for all provided values
- State transition correctness
- Event emission for all operations
- Error rejection for invalid inputs

### Integration Testing

Integration tests will use mock SIP.js components to verify:
- Full call lifecycle (create → ring → answer → end)
- Registration flow with token updates
- Hold/unhold operations
- Transfer operations
- Error scenarios with various SIP response codes

### Test Organization

```
tests/
├── unit/
│   ├── config-manager.test.ts
│   ├── registration-manager.test.ts
│   ├── call-manager.test.ts
│   ├── state-manager.test.ts
│   └── event-emitter.test.ts
├── property/
│   ├── singleton.property.test.ts
│   ├── configuration.property.test.ts
│   ├── call-operations.property.test.ts
│   ├── state-transitions.property.test.ts
│   └── event-emission.property.test.ts
└── integration/
    ├── call-lifecycle.test.ts
    ├── registration-flow.test.ts
    └── error-scenarios.test.ts
```

### Mocking Strategy

- Mock SIP.js UserAgent, Registerer, Inviter, and Session classes
- Mock WebRTC MediaStream and RTCPeerConnection for media testing
- Use dependency injection to allow test doubles
- Create test fixtures for common SIP messages and responses

## Implementation Notes

### Build Configuration

- Use Vite for building and bundling
- Target ES2025 for modern browser support
- Generate both ESM and UMD bundles
- Include source maps for debugging
- Tree-shaking enabled for optimal bundle size

### Dependencies

Required:
- sip.js: ^0.20.0 (SIP protocol implementation)
- uuid: ^9.0.0 (UUID generation for Call-IDs)
- jose: ^5.0.0 (JWT decoding and validation)

Dev Dependencies:
- vite: ^5.0.0 (build tool)
- typescript: ^5.0.0 (type checking)
- vitest: ^1.0.0 (testing framework)
- fast-check: ^3.0.0 (property-based testing)

### Browser Compatibility

- Chrome/Edge: 90+
- Firefox: 88+
- Safari: 14+
- WebRTC support required

### Performance Considerations

- Lazy initialization of SIP.js components
- Event listener cleanup to prevent memory leaks
- Efficient state management with minimal object creation
- Debounce rapid state changes
- Connection pooling for WebSocket

### Security Considerations

- JWT tokens stored in memory only (not localStorage)
- JWT tokens contain registration credentials (username, domain, display name)
- JWT signature validation using appId/secret from config
- Secure WebSocket (WSS) support
- Input validation for all user-provided data
- Sanitize SIP headers to prevent injection
- CORS handling for browser restrictions

### Dynamic Parameter Management

Based on SIP.js internal architecture analysis, our SDK will leverage **reference-based parameter passing** for efficient configuration updates:

#### Header Management Strategy

```typescript
class CallSDK {
  private registrationHeaders: string[] = [];
  private defaultCallHeaders: string[] = [];
  
  // SIP.js maintains references to these arrays
  private initializeComponents() {
    this.registerer = new Registerer(this.userAgent, {
      extraHeaders: this.registrationHeaders  // Reference passed
    });
  }
  
  // Dynamic updates modify referenced arrays
  updateToken(token: string) {
    const tokenIndex = this.registrationHeaders.findIndex(h => h.startsWith('X-Token:'));
    if (tokenIndex >= 0) {
      this.registrationHeaders[tokenIndex] = `X-Token: ${token}`;
    } else {
      this.registrationHeaders.push(`X-Token: ${token}`);
    }
    // Next re-REGISTER automatically uses updated token
  }
}
```

#### Why This Works

1. **SIP.js Behavior**: Copies array contents at request creation time, not at constructor time
2. **Reference Maintenance**: Arrays passed to SIP.js constructors maintain references
3. **Dynamic Reading**: Each SIP operation reads current array contents
4. **Memory Efficiency**: No object recreation needed for parameter updates

#### Implementation Benefits

- **Token Updates**: Seamless JWT token refresh without re-initialization
- **Call Headers**: Dynamic header injection per call (DID, timestamp, business vars)
- **Configuration Changes**: Runtime parameter updates without service interruption
- **Performance**: Minimal overhead for frequent parameter changes

#### Custom Call-ID Management

SIP.js supports custom Call-ID through `OutgoingRequestMessageOptions.callId`:

```typescript
class CallSDK {
  makeCall(targetUri: string, options: MakeCallOptions): Promise<CallSession> {
    const callId = options.callId || this.generateUUID();
    
    // Create outgoing request with custom Call-ID
    const inviterOptions: InviterOptions = {
      params: {
        callId: callId  // Custom Call-ID passed to SIP.js
      },
      extraHeaders: this.buildCallHeaders(options)
    };
    
    const inviter = new Inviter(this.userAgent, targetUri, inviterOptions);
    
    // Verify Call-ID is set correctly
    console.assert(inviter.request.callId === callId, 'Call-ID mismatch');
    
    return inviter.invite();
  }
  
  private generateUUID(): string {
    // Generate UUID v7 for time-ordered Call-IDs
    return uuidv7();
  }
}
```

#### Call-ID Implementation Details

1. **UUID Generation**: Use UUID v7 for time-ordered, unique Call-IDs
2. **Parameter Passing**: Pass `callId` through `InviterOptions.params.callId`
3. **Validation**: Verify Call-ID is correctly set in outgoing request
4. **Consistency**: Ensure same Call-ID used throughout call lifecycle

### Registration Flow

1. **Registration Parameters**: Client provides minimum required parameters:
   - `extension`: SIP extension (e.g., "1001")
   - `domain`: SIP domain (e.g., "example.com")
   - `token`: JWT token for authentication

2. **Registration Process**:
   - SDK creates SIP URI: `sip:extension@domain`
   - Includes JWT token in X-Token header for server validation
   - Server validates token and registers the extension

3. **Token Updates**:
   - New JWT tokens can be provided via updateToken()
   - Automatic re-registration with new token
   - Extension and domain remain the same during token updates

### Extensibility Points

1. **Status Observers**: Interface for external components to observe SDK state
```typescript
interface StatusObserver {
  onStateChange(state: SdkState): void;
  onCallStateChange(call: CallSession): void;
  onRegistrationStateChange(state: RegistrationState): void;
}
```

2. **Plugin System**: Registration mechanism for future gadgets
```typescript
interface SdkPlugin {
  name: string;
  initialize(sdk: CallSDK): void;
  dispose(): void;
}
```

3. **Event Middleware**: Intercept and transform events before emission
```typescript
interface EventMiddleware {
  process(event: string, data: any): { event: string; data: any };
}
```

### Memory Bank Integration

After each implementation task, a summary will be written to `memories_bank/` directory with:
- Task description
- Key implementation details
- Files created/modified
- Important decisions made
- Known issues or TODOs

Format:
```
memories_bank/
├── task-001-sdk-initialization.md
├── task-002-registration-manager.md
├── task-003-call-manager.md
└── ...
```

Each file will contain:
- Date and task ID
- Brief context
- What was implemented
- Key code locations
- Next steps or dependencies
