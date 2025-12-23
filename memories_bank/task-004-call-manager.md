# Task 004: Call Manager Implementation

## Overview
Implemented basic call management functionality with CallManager class, custom Call-ID support, and comprehensive header management for DID, trace timestamps, and business variables.

## Key Implementation Details

### CallManager Class Structure
- Created CallManager class with UserAgent dependency
- Implemented makeCall() method with target URI and options
- Added UUID v7 generation for Call-IDs using uuid library
- Integrated with SIP.js Inviter for outbound calls

### Custom Call-ID Implementation
- Used UUID v7 for Call-ID generation (time-ordered UUIDs)
- Implemented custom Call-ID override in makeCall options
- Integrated Call-ID into SIP.js Inviter configuration
- Call-ID format: standard UUID v7 string

### Header Management Strategy
- Implemented reference-based header arrays for dynamic updates
- Added support for X-DID header for DID routing
- Added X-TS header for trace timestamps (millisecond precision)
- Added business variables as X-BV-{key} custom headers
- Headers are built dynamically from MakeCallOptions

### SIP.js Integration Approach
- Used SIP.js Inviter class for outbound call creation
- Configured Inviter with custom headers and Call-ID
- Integrated with UserAgent for SIP transport
- Handled Inviter state changes for call tracking

### Call State Tracking
- Implemented basic call state enumeration
- Added CallSession interface for call metadata
- Tracked call direction (outbound), start time, state
- Integrated with SIP.js Inviter state changes

## Code Structure

### CallManager Methods
```typescript
makeCall(targetUri: string, options?: MakeCallOptions): Promise<CallSession>
```

### Header Building Logic
- DID: `X-DID: ${options.did}`
- Trace: `X-TS: ${Date.now()}`
- Business vars: `X-BV-${key}: ${value}`

### Call-ID Generation
- Uses uuid v7 for time-ordered identifiers
- Fallback to SIP.js default if generation fails
- Consistent format across all calls

## Testing Results

### GUI Example (call-test.html)
- Successfully tested call creation with custom Call-IDs
- Verified header injection (DID, trace, business vars)
- Confirmed SIP.js integration and Inviter creation
- Call state tracking working correctly

### Key Findings
- UUID v7 provides excellent Call-ID uniqueness and ordering
- Reference-based header management allows dynamic updates
- SIP.js Inviter integration is straightforward
- Custom headers properly included in INVITE requests

## Challenges Encountered

### SIP.js Parameter Passing
- Initial confusion about Inviter options structure
- Required understanding of SIP.js internal header handling
- Resolved by studying SIP.js source code and examples

### Call-ID Override
- SIP.js has default Call-ID generation
- Required explicit override in Inviter configuration
- Ensured custom Call-ID takes precedence

## Implementation Decisions

### UUID v7 Choice
- Chose UUID v7 over v4 for time-ordering benefits
- Provides chronological sorting of Call-IDs
- Better for debugging and call tracking

### Header Prefix Strategy
- Used X-DID, X-TS, X-BV- prefixes for custom headers
- Follows SIP header naming conventions
- Avoids conflicts with standard SIP headers

### Reference-Based Headers
- Used array references for dynamic header updates
- Allows runtime modification without recreation
- Consistent with registration manager approach

## Next Steps
- Implement call state change handling
- Add call termination (hangup) functionality
- Integrate with event system for call notifications
- Add error handling for call failures

## Code Snippets

### Call Creation Flow
```typescript
const callId = options?.callId || uuidv7();
const extraHeaders = this.buildHeaders(options);
const inviter = new Inviter(this.userAgent, targetUri, {
  extraHeaders,
  params: { callId }
});
```

### Header Building
```typescript
private buildHeaders(options?: MakeCallOptions): string[] {
  const headers: string[] = [];
  if (options?.did) headers.push(`X-DID: ${options.did}`);
  if (options?.trace) headers.push(`X-TS: ${Date.now()}`);
  // Business variables as X-BV-{key}: {value}
  return headers;
}
```