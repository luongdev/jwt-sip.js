# Requirements Document

## Introduction

SDK này cung cấp một wrapper TypeScript cho SIP.js, được thiết kế để đơn giản hóa việc tích hợp tính năng VoIP vào các ứng dụng web browser. SDK hỗ trợ registration với JWT authentication, quản lý cuộc gọi audio cơ bản với các tính năng hold/transfer/mute, và cung cấp event-driven API kết hợp với Promise-based operations.

## Glossary

- **SDK**: Software Development Kit - bộ công cụ phát triển phần mềm
- **SIP**: Session Initiation Protocol - giao thức khởi tạo phiên kết nối
- **UserAgent**: Đối tượng SIP.js đại diện cho một SIP endpoint
- **Registerer**: Đối tượng SIP.js quản lý việc đăng ký với SIP server
- **Inviter**: Đối tượng SIP.js tạo cuộc gọi đi
- **Session**: Một phiên cuộc gọi SIP đang hoạt động
- **JWT**: JSON Web Token - token xác thực dạng JSON
- **WebSocket**: Giao thức kết nối hai chiều giữa browser và server
- **SDP**: Session Description Protocol - giao thức mô tả phiên media
- **DTMF**: Dual-Tone Multi-Frequency - tín hiệu âm thanh cho phím bấm
- **Blind Transfer**: Chuyển cuộc gọi trực tiếp mà không tham gia
- **Hold**: Tạm dừng audio trong cuộc gọi
- **Mute**: Tắt microphone trong cuộc gọi
- **MediaStream**: Đối tượng WebRTC chứa audio/video tracks từ microphone hoặc camera
- **AudioContext**: Đối tượng Web Audio API để xử lý và điều khiển audio
- **AudioNode**: Các node trong Web Audio API để xử lý audio (gain, filter, etc.)
- **Silent Audio**: Audio không nghe được dùng để ngăn browser pause AudioContext
- **Echo Cancellation**: Tính năng loại bỏ tiếng vọng trong cuộc gọi audio

## Requirements

### Requirement 1

**User Story:** Là một developer, tôi muốn khởi tạo SDK với cấu hình cần thiết, để có thể kết nối đến SIP server và bắt đầu sử dụng các tính năng VoIP

#### Acceptance Criteria

1. WHEN a developer calls the SDK initialization method with valid configuration THEN the SDK SHALL create and configure a UserAgent instance with the provided parameters
2. WHEN the configuration includes server URLs THEN the SDK SHALL validate and configure WebSocket transport with the primary server URL
3. WHEN the configuration is provided THEN the SDK SHALL store server connection parameters without domain information
4. WHEN the configuration includes OAuth2/OIDC parameters (appId, secret) THEN the SDK SHALL store these as required configuration for token operations
5. WHEN the configuration includes timeout values THEN the SDK SHALL apply these to the UserAgent transport and session options
6. WHEN initialization is called multiple times THEN the SDK SHALL return the same singleton instance
7. WHEN required configuration parameters are missing THEN the SDK SHALL reject initialization with a descriptive error message

### Requirement 2

**User Story:** Là một developer, tôi muốn đăng ký UserAgent với SIP server sử dụng JWT authentication, để thiết lập kết nối và có thể nhận/thực hiện cuộc gọi

#### Acceptance Criteria

1. WHEN the register method is called with extension, domain, and JWT token THEN the SDK SHALL send a REGISTER request using extension@domain as SIP URI and include the token in the X-Token header
2. WHEN registration succeeds THEN the SDK SHALL emit a "registered" event with registration details
3. WHEN registration fails with 403 Forbidden THEN the SDK SHALL emit a "registrationForbidden" event with error details
4. WHEN registration fails with other error codes THEN the SDK SHALL emit a "registrationFailed" event with the status code and reason
5. WHEN the UserAgent is not started THEN the SDK SHALL start the UserAgent before attempting registration
6. WHEN re-registration is needed THEN the SDK SHALL use the SIP.js built-in re-registration mechanism
7. WHEN the JWT token is updated THEN the SDK SHALL provide a method to update the extraHeaders array for subsequent re-registration requests

### Requirement 3

**User Story:** Là một developer, tôi muốn thực hiện cuộc gọi đi đến một số điện thoại hoặc SIP URI, để người dùng có thể giao tiếp với người khác

#### Acceptance Criteria

1. WHEN the makeCall method is called with a valid target URI and options THEN the SDK SHALL create an Inviter and send an INVITE request
2. WHEN the target URI is invalid THEN the SDK SHALL reject the call with an error message indicating invalid URI format
3. WHEN the makeCall options include a callId THEN the SDK SHALL use the provided callId for the INVITE request
4. WHEN the makeCall options do not include a callId THEN the SDK SHALL generate a unique Call-ID using UUID format
5. WHEN the makeCall options include a did parameter THEN the SDK SHALL add an X-DID custom header with the did value to the INVITE request
6. WHEN the makeCall options include trace set to true THEN the SDK SHALL add an X-TS header with the current timestamp in milliseconds to the INVITE request
7. WHEN the INVITE is sent THEN the SDK SHALL configure the session for audio-only with constraints {audio: true, video: false}
8. WHEN extra headers are provided in options THEN the SDK SHALL include them in the INVITE request
9. WHEN early media is available (183 Session Progress with SDP) THEN the SDK SHALL enable early media playback automatically
10. WHEN a call is already active THEN the SDK SHALL reject new outgoing call attempts with an error indicating a call is in progress

### Requirement 4

**User Story:** Là một developer, tôi muốn theo dõi trạng thái của cuộc gọi qua các events, để cập nhật UI và xử lý logic nghiệp vụ phù hợp

#### Acceptance Criteria

1. WHEN an INVITE is sent successfully THEN the SDK SHALL emit a "callCreated" event with call details including callId and target URI
2. WHEN a 180 Ringing response is received THEN the SDK SHALL emit a "callRinging" event with call information
3. WHEN a 200 OK response is received and media is established THEN the SDK SHALL emit a "callAnswered" event with session details
4. WHEN a call ends normally (BYE received or sent) THEN the SDK SHALL emit a "callEnded" event with call duration and termination reason
5. WHEN a call fails (4xx, 5xx, 6xx responses or network errors) THEN the SDK SHALL emit a "callFailed" event with status code and error details
6. WHEN a 486 Busy Here response is received THEN the SDK SHALL emit "callFailed" with reason "busy"
7. WHEN a 487 Request Terminated response is received THEN the SDK SHALL emit "callFailed" with reason "cancelled"
8. WHEN a 503 Service Unavailable response is received THEN the SDK SHALL emit "callFailed" with reason "service_unavailable"

### Requirement 5

**User Story:** Là một developer, tôi muốn tạm dừng (hold) cuộc gọi đang hoạt động, để người dùng có thể tạm ngừng giao tiếp mà không kết thúc cuộc gọi

#### Acceptance Criteria

1. WHEN the hold method is called on an active call THEN the SDK SHALL send a re-INVITE with sendonly SDP direction
2. WHEN the hold operation succeeds THEN the SDK SHALL emit a "callHeld" event and update the call state to "held"
3. WHEN the hold operation fails THEN the SDK SHALL emit an error event and maintain the current call state
4. WHEN hold is called on a call that is not in "answered" state THEN the SDK SHALL reject the operation with an error
5. WHEN hold is called on a call that is already held THEN the SDK SHALL reject the operation with an error indicating the call is already on hold

### Requirement 6

**User Story:** Là một developer, tôi muốn tiếp tục (unhold) cuộc gọi đang bị tạm dừng, để khôi phục giao tiếp audio hai chiều

#### Acceptance Criteria

1. WHEN the unhold method is called on a held call THEN the SDK SHALL send a re-INVITE with sendrecv SDP direction
2. WHEN the unhold operation succeeds THEN the SDK SHALL emit a "callResumed" event and update the call state to "answered"
3. WHEN the unhold operation fails THEN the SDK SHALL emit an error event and maintain the held state
4. WHEN unhold is called on a call that is not in "held" state THEN the SDK SHALL reject the operation with an error

### Requirement 7

**User Story:** Là một developer, tôi muốn tắt/bật microphone (mute/unmute) trong cuộc gọi, để người dùng có thể kiểm soát việc truyền audio của mình

#### Acceptance Criteria

1. WHEN the mute method is called on an active call THEN the SDK SHALL disable the local audio track without sending SIP signaling
2. WHEN mute succeeds THEN the SDK SHALL emit a "callMuted" event and update the mute state to true
3. WHEN the unmute method is called on a muted call THEN the SDK SHALL enable the local audio track
4. WHEN unmute succeeds THEN the SDK SHALL emit a "callUnmutnt and upd mute/unis called on a call that is not active THEN the SDK SHALL reject the operation with an error

### Requirement 8

**User Story:** Là một developer, tôi muốn chuyển cuộc gọi đến một số khác (blind transfer), để người dùng có thể chuyển hướng cuộc gọi mà không cần tham gia

#### Acceptance Criteria

1. WHEN the blindTransfer method is called with a valid target URI THEN the SDK SHALL send a REFER request with the Refer-To header containing the target URI
2. WHEN the transfer is accepted (202 Accepted) THEN the SDK SHALL emit a "transferInitiated" event
3. WHEN the transfer completes successfully (NOTIFY with 200 OK) THEN the SDK SHALL emit a "transferSucceeded" event and terminate the original session
4. WHEN the transfer fails (NOTIFY with 4xx, 5xx, 6xx) THEN the SDK SHALL emit a "transferFailed" event with the failure reason
5. WHEN the target URI for transfer is invalid THEN the SDK SHALL reject the operation with an error
6. WHEN transfer is called on a call that is not active THEN the SDK SHALL reject the operation with an error

### Requirement 9

**User Story:** Là một developer, tôi muốn kết thúc cuộc gọi đang hoạt động, để người dùng có thể ngắt kết nối khi hoàn thành giao tiếp

#### Acceptance Criteria

1. WHEN the hangup method is called on an active call THEN the SDK SHALL send a BYE request to terminate the session
2. WHEN the hangup method is called on a ringing outgoing call THEN the SDK SHALL send a CANCEL request
3. WHEN the session is terminated successfully THEN the SDK SHALL emit a "callEnded" event with termination details
4. WHEN hangup is called and no active call exists THEN the SDK SHALL reject the operation with an error
5. WHEN the remote party sends a BYE THEN the SDK SHALL respond with 200 OK and emit a "callEnded" event

### Requirement 10

**User Story:** Là một developer, tôi muốn SDK tự động từ chối cuộc gọi đến khi đã có cuộc gọi đang hoạt động, để đảm bảo chỉ có một cuộc gọi tại một thời điểm

#### Acceptance Criteria

1. WHEN an incoming INVITE is received and no call is active THEN the SDK SHALL emit an "incomingCall" event with caller information
2. WHEN an incoming INVITE is received and a call is already in "answered" state THEN the SDK SHALL automatically send a 486 Busy Here response
3. WHEN an incoming INVITE is received and a call is in "ringing" or "created" state THEN the SDK SHALL automatically send a 486 Busy Here response
4. WHEN automatically rejecting an incoming call THEN the SDK SHALL include a Reason header indicating "busy - another call in progress"
5. WHEN the SDK is not registered THEN incoming INVITEs SHALL be rejected with 403 Forbidden

### Requirement 11

**User Story:** Là một developer, tôi muốn SDK cung cấp logging và debugging capabilities, để có thể troubleshoot các vấn đề trong quá trình phát triển và production

#### Acceptance Criteria

1. WHEN the SDK is initialized with a log level configuration THEN the SDK SHALL configure the SIP.js logger with the specified level
2. WHEN the SDK performs operations THEN the SDK SHALL log important events and state changes using the configured logger
3. WHEN errors occur THEN the SDK SHALL log error details with sufficient context for debugging
4. WHEN the log level is set to "debug" THEN the SDK SHALL enable SIP.js built-in logging
5. WHEN no log level is specified THEN the SDK SHALL default to "warn" level

### Requirement 12

**User Story:** Là một developer, tôi muốn SDK có kiến trúc mở rộng cho status management và gadget integration, để có thể thêm các tính năng nâng cao trong tương lai

#### Acceptance Criteria

1. WHEN the SDK is designed THEN the architecture SHALL separate core call logic from status management concerns
2. WHEN the SDK is designed THEN the architecture SHALL provide extension points for status observers or plugins
3. WHEN the SDK is designed THEN the architecture SHALL use interfaces or abstract classes to define contracts for extensibility
4. WHEN the SDK is designed THEN the architecture SHALL allow external components to subscribe to SDK events without modifying core code
5. WHEN the SDK is designed THEN the architecture SHALL support dependency injection or plugin registration patterns for future gadgets

### Requirement 13

**User Story:** Là một developer, tôi muốn SDK cung cấp TypeScript types đầy đủ, để có type safety và autocomplete trong quá trình phát triển

#### Acceptance Criteria

1. WHEN the SDK is built THEN the SDK SHALL export TypeScript declaration files (.d.ts) for all public APIs
2. WHEN the SDK defines configuration options THEN the SDK SHALL provide TypeScript interfaces with JSDoc comments
3. WHEN the SDK emits events THEN the SDK SHALL define TypeScript types for all event payloads
4. WHEN the SDK methods return values THEN the SDK SHALL use specific TypeScript return types instead of any
5. WHEN the SDK is imported in a TypeScript project THEN developers SHALL receive full type checking and IntelliSense support

### Requirement 14

**User Story:** Là một developer, tôi muốn SDK xử lý các SIP response codes phổ biến một cách thích hợp, để ứng dụng có thể phản hồi chính xác với các tình huống khác nhau

#### Acceptance Criteria

1. WHEN a 407 Proxy Authentication Required response is received THEN the SDK SHALL attempt to authenticate using configured credentials
2. WHEN authentication fails after retry THEN the SDK SHALL emit an "authenticationFailed" event
3. WHEN a 408 Request Timeout response is received THEN the SDK SHALL emit a "callFailed" event with reason "timeout"
4. WHEN a 480 Temporarily Unavailable response is received THEN the SDK SHALL emit a "callFailed" event with reason "unavailable"
5. WHEN a 487 Request Terminated response is received during call setup THEN the SDK SHALL emit a "callFailed" event with reason "cancelled"
6. WHEN a 503 Service Unavailable response is received THEN the SDK SHALL emit a "callFailed" event with reason "service_unavailable"
7. WHEN an unhandled 4xx, 5xx, or 6xx response is received THEN the SDK SHALL emit a "callFailed" event with the status code and reason phrase

### Requirement 15

**User Story:** Là một developer, tôi muốn dispose SDK instance và UserAgent khi không còn sử dụng, để giải phóng tài nguyên và ngắt kết nối đúng cách

#### Acceptance Criteria

1. WHEN the dispose method is called THEN the SDK SHALL terminate any active call sessions
2. WHEN the dispose method is called THEN the SDK SHALL unregister from the SIP server if currently registered
3. WHEN the dispose method is called THEN the SDK SHALL stop the UserAgent and close WebSocket connections
4. WHEN the dispose method is called THEN the SDK SHALL clear all event listeners and internal state
5. WHEN the dispose method is called THEN the SDK SHALL reset the singleton instance to allow re-initialization
6. WHEN dispose completes THEN the SDK SHALL emit a "disposed" event
7. WHEN any SDK method is called after dispose THEN the SDK SHALL reject the operation with an error indicating the SDK has been disposed

### Requirement 16

**User Story:** Là một AI model, tôi muốn ghi lại context và summary của các tasks đã implement, để các phiên làm việc sau có thể đọc lại và hiểu được những gì đã hoàn thành

#### Acceptance Criteria

1. WHEN any task is completed THEN the AI model SHALL write a summary of what was implemented to the memories_bank directory
2. WHEN writing to memories_bank THEN the AI model SHALL include brief context about the task and key implementation details
3. WHEN writing to memories_bank THEN the AI model SHALL use concise language to describe completed work
4. WHEN a new session starts THEN the AI model SHALL be able to read memories_bank files to understand previous work context
5. WHEN multiple tasks are completed THEN the AI model SHALL maintain separate or organized summaries for each task or feature area

### Requirement 17

**User Story:** Là một AI model implementing code, tôi muốn tuân thủ coding standards, để code dễ đọc và maintain

#### Acceptance Criteria

1. WHEN code is written THEN the AI model SHALL NOT include any comments except TODO comments
2. WHEN files need to be generated THEN the AI model SHALL NOT create any markdown (.md) or shell script (.sh) files without explicit approval
3. WHEN TypeScript types need documentation THEN the AI model SHALL use JSDoc comments for type definitions only
4. WHEN TODO comments are needed THEN the AI model SHALL format them as standard TODO comments with clear descriptions

### Requirement 18

**User Story:** Là một developer, tôi muốn SDK quản lý audio input stream từ microphone hoặc nhận input stream tùy chỉnh, để có thể kiểm soát nguồn audio cho cuộc gọi

#### Acceptance Criteria

1. WHEN the SDK is initialized without a custom input stream THEN the SDK SHALL request microphone access and create a default MediaStream for audio input
2. WHEN the SDK is initialized with a custom MediaStream THEN the SDK SHALL use the provided stream as the audio input source
3. WHEN microphone access is denied THEN the SDK SHALL emit an "audioInputFailed" event with permission error details
4. WHEN the input stream is provided THEN the SDK SHALL validate that it contains at least one audio track
5. WHEN the input stream is invalid or empty THEN the SDK SHALL reject initialization with a descriptive error message
6. WHEN the input stream changes during a call THEN the SDK SHALL provide a method to update the audio input source
7. WHEN updating the input stream THEN the SDK SHALL replace the audio track in the active peer connection without interrupting the call

### Requirement 19

**User Story:** Là một developer, tôi muốn SDK quản lý AudioContext để xử lý audio output và tránh browser tự động pause, để đảm bảo audio hoạt động ổn định

#### Acceptance Criteria

1. WHEN the SDK is initialized without a custom AudioContext THEN the SDK SHALL create a new AudioContext instance
2. WHEN the SDK is initialized with a custom AudioContext THEN the SDK SHALL use the provided AudioContext for audio processing
3. WHEN the AudioContext is created or provided THEN the SDK SHALL validate that it is in a usable state
4. WHEN the AudioContext is in "suspended" state THEN the SDK SHALL attempt to resume it before audio operations
5. WHEN AudioContext creation fails THEN the SDK SHALL emit an "audioContextFailed" event with error details
6. WHEN the SDK needs to prevent browser audio suspension THEN the SDK SHALL play silent audio through the AudioContext periodically
7. WHEN silent audio is played THEN the SDK SHALL use a minimal audio buffer to avoid audible artifacts

### Requirement 20

**User Story:** Là một developer, tôi muốn SDK tự động phát silent noise để ngăn browser pause AudioContext, để đảm bảo audio luôn sẵn sàng cho cuộc gọi

#### Acceptance Criteria

1. WHEN the AudioContext is active THEN the SDK SHALL create a silent audio source and connect it to the AudioContext destination
2. WHEN the silent audio source is created THEN the SDK SHALL use a low-frequency oscillator or audio buffer with minimal volume
3. WHEN the SDK starts THEN the SDK SHALL begin playing silent audio immediately to keep AudioContext active
4. WHEN the SDK is disposed THEN the SDK SHALL stop the silent audio source and disconnect it from AudioContext
5. WHEN the browser attempts to suspend AudioContext THEN the silent audio SHALL prevent automatic suspension
6. WHEN silent audio is playing THEN the SDK SHALL ensure it is completely inaudible to users
7. WHEN AudioContext state changes to "suspended" THEN the SDK SHALL attempt to resume it and restart silent audio

### Requirement 21

**User Story:** Là một developer, tôi muốn SDK phát audio từ remote peer qua AudioContext và thu audio từ microphone, để xử lý audio input/output trong cuộc gọi

#### Acceptance Criteria

1. WHEN a call is established THEN the SDK SHALL connect the remote audio stream to the AudioContext for output processing
2. WHEN connecting remote audio THEN the SDK SHALL create audio nodes to route remote audio to speakers or headphones
3. WHEN capturing microphone audio THEN the SDK SHALL connect the input MediaStream to the peer connection for transmission
4. WHEN audio routing is established THEN the SDK SHALL provide volume control for both input and output audio
5. WHEN audio processing fails THEN the SDK SHALL emit an "audioProcessingFailed" event with error details
6. WHEN the call ends THEN the SDK SHALL disconnect all audio nodes and clean up audio routing
7. WHEN audio feedback occurs THEN the SDK SHALL provide echo cancellation through AudioContext processing nodes

### Requirement 22

**User Story:** Là một developer, tôi muốn SDK ghi lại summary các tính năng đang thảo luận và implement vào memories_bank, để có thể đọc lại context qua mỗi phiên làm việc

#### Acceptance Criteria

1. WHEN a feature is discussed or implemented THEN the SDK development process SHALL create or update a summary file in the memories_bank directory
2. WHEN the summary is written THEN the file SHALL include key decisions, feature descriptions, and implementation notes
3. WHEN a new work session begins THEN the developer SHALL be able to read the memories_bank to understand previous context
4. WHEN features evolve THEN the memories_bank SHALL be updated to reflect current state and decisions
5. WHEN the memories_bank directory does not exist THEN the SDK development process SHALL create it before writing summaries
