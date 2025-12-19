# SIP.js Parameter Passing Analysis

## Date: 2025-01-19
## Context: Analyzing SIP.js parameter passing mechanisms for dynamic configuration updates

## Key Findings

### 1. Reference-Based Parameter Passing

SIP.js uses **reference-based parameter passing** for arrays and objects, which allows for dynamic updates after initialization:

#### Registration Example:
```typescript
// extraHeaders is passed by reference
let extraHeaders = [`X-Token: ${initialToken}`];
let registerer = new Registerer(userAgent, { extraHeaders });

// Later, update the array content - SIP.js will use updated values
const updateToken = (newToken) => {
  extraHeaders[0] = `X-Token: ${newToken}`;  // Modifies the referenced array
}

// Next re-REGISTER will use the updated token
registerer.register({ requestOptions: { extraHeaders } });
```

#### Call Example:
```typescript
// extraHeaders array passed by reference
const extraHeaders = [];
const inviterOptions = { extraHeaders };
const inviter = new Inviter(userAgent, targetUri, inviterOptions);

// Modify headers before sending INVITE
extraHeaders.push('X-DID: 12345');
extraHeaders.push('X-TS: ' + Date.now());

inviter.invite({ requestOptions: { extraHeaders } });
```

### 2. Deep Copy vs Reference Behavior

SIP.js has **mixed behavior** for parameter handling:

#### Arrays are COPIED (but references maintained):
```typescript
// In Registerer constructor:
this.options.extraContactHeaderParams = (this.options.extraContactHeaderParams || []).slice();
this.options.extraHeaders = (this.options.extraHeaders || []).slice();
```

#### Objects are MERGED:
```typescript
// In Inviter constructor:
const inviterOptions: InviterOptions = { ...options };
inviterOptions.params = { ...options.params };
```

### 3. Dynamic Configuration Update Patterns

#### Pattern 1: Array Reference Updates
```typescript
class CallSDK {
  private registrationHeaders: string[] = [];
  private callHeaders: string[] = [];
  
  constructor(config) {
    this.registerer = new Registerer(userAgent, {
      extraHeaders: this.registrationHeaders  // Pass reference
    });
  }
  
  updateToken(newToken: string) {
    // Update the referenced array - next re-REGISTER uses new token
    this.registrationHeaders[0] = `X-Token: ${newToken}`;
  }
  
  makeCall(targetUri: string, options: MakeCallOptions) {
    // Clear and rebuild headers for each call
    this.callHeaders.length = 0;
    if (options.did) this.callHeaders.push(`X-DID: ${options.did}`);
    if (options.trace) this.callHeaders.push(`X-TS: ${Date.now()}`);
    
    return new Inviter(userAgent, targetUri, {
      extraHeaders: this.callHeaders  // Pass reference
    });
  }
}
```

#### Pattern 2: Options Object Updates
```typescript
class CallSDK {
  private registererOptions: RegistererOptions;
  
  constructor(config) {
    this.registererOptions = {
      extraHeaders: [],
      // other options...
    };
  }
  
  updateRegistrationOptions(updates: Partial<RegistererOptions>) {
    // Merge updates into existing options
    Object.assign(this.registererOptions, updates);
  }
  
  register(extension: string, domain: string, token: string) {
    // Update headers before registration
    this.registererOptions.extraHeaders = [`X-Token: ${token}`];
    
    return new Registerer(userAgent, this.registererOptions);
  }
}
```

### 4. Why This Works

#### SIP.js Internal Behavior:
1. **Constructor Phase**: SIP.js copies array references but maintains the reference to the original array
2. **Execution Phase**: When sending requests, SIP.js reads current array contents
3. **Re-execution**: Subsequent calls read updated array contents

#### Key Code Evidence:
```typescript
// In OutgoingRequestMessage constructor:
if (extraHeaders && extraHeaders.length) {
  this.extraHeaders = extraHeaders.slice();  // Creates new array with current contents
}

// In toString() method:
for (const header of this.extraHeaders) {
  msg += header.trim() + "\r\n";  // Reads current array contents
}
```

### 5. Practical Implementation Strategy

#### For Our SDK:
```typescript
class CallSDK {
  private registrationHeaders: string[] = [];
  private defaultCallHeaders: string[] = [];
  
  // Initialize with reference-based arrays
  private initializeRegisterer() {
    this.registerer = new Registerer(this.userAgent, {
      extraHeaders: this.registrationHeaders
    });
  }
  
  // Dynamic token updates
  updateToken(token: string) {
    const tokenHeaderIndex = this.registrationHeaders.findIndex(h => h.startsWith('X-Token:'));
    if (tokenHeaderIndex >= 0) {
      this.registrationHeaders[tokenHeaderIndex] = `X-Token: ${token}`;
    } else {
      this.registrationHeaders.push(`X-Token: ${token}`);
    }
  }
  
  // Dynamic call header management
  makeCall(targetUri: string, options: MakeCallOptions) {
    const callHeaders = [...this.defaultCallHeaders];  // Start with defaults
    
    if (options.did) callHeaders.push(`X-DID: ${options.did}`);
    if (options.trace) callHeaders.push(`X-TS: ${Date.now()}`);
    if (options.businessVars) {
      Object.entries(options.businessVars).forEach(([key, value]) => {
        callHeaders.push(`X-${key}: ${value}`);
      });
    }
    
    return new Inviter(this.userAgent, targetUri, {
      extraHeaders: callHeaders
    });
  }
}
```

## Benefits of This Approach

1. **Memory Efficiency**: No need to recreate objects for parameter updates
2. **Performance**: Minimal overhead for configuration changes
3. **Flexibility**: Can update parameters between operations
4. **Compatibility**: Works with SIP.js's existing architecture

## Limitations

1. **Array References**: Must be careful not to lose array references
2. **Timing**: Updates must happen before SIP.js reads the arrays
3. **State Management**: Need to track which parameters have been updated

## Implementation Notes

- Use array references for headers that change frequently (tokens, call-specific headers)
- Use object merging for options that change less frequently
- Maintain separate header arrays for different operation types (registration vs calls)
- Clear and rebuild arrays when needed to avoid stale data

## Next Steps

1. Implement reference-based header management in our SDK
2. Create helper methods for common header updates (token, DID, timestamp)
3. Add validation to ensure headers are updated before SIP operations
4. Test dynamic updates with real SIP server interactions