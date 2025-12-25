export interface CallSDKConfig {
  serverUrl: string;
  appId: string;
  secret: string;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
  audioInputStream?: MediaStream;
  audioContext?: AudioContext;
}

export interface MakeCallOptions {
  callId?: string;
  did?: string;
  trace?: boolean;
  businessVars?: Record<string, string>;
}

export interface CallSession {
  callId: string;
  targetUri: string;
  state: string;
  direction: 'inbound' | 'outbound';
  startTime?: number;
  answerTime?: number;
  endTime?: number;
  isMuted: boolean;
  isHeld: boolean;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface SdkState {
  isInitialized: boolean;
  isRegistered: boolean;
  currentCall: CallSession | null;
  registrationState: string;
}

export interface JwtPayload {
  exp: number;
  iat: number;
  [key: string]: any;
}

export interface RegistrationOptions {
  expires?: number;
}

export interface RegistrationEventData {
  timestamp: number;
}

export interface RegisteredEventData extends RegistrationEventData {
  expires: number;
}

export interface UnregisteredEventData extends RegistrationEventData {
}

export interface RegistrationForbiddenEventData extends RegistrationEventData {
  statusCode: number;
  reason: string;
}

export interface RegistrationFailedEventData extends RegistrationEventData {
  statusCode: number;
  reason: string;
}

export interface CallEventData {
  callId: string;
  targetUri?: string;
  timestamp: number;
}

export interface CallCreatedEventData extends CallEventData {
  direction: 'inbound' | 'outbound';
}

export interface CallEndedEventData extends CallEventData {
  reason?: string;
  duration?: number;
}

export interface CallFailedEventData extends CallEventData {
  error: string;
  statusCode?: number;
}

export interface CallHeldEventData extends CallEventData {
}

export interface CallResumedEventData extends CallEventData {
}

export interface CallMutedEventData extends CallEventData {
}

export interface CallUnmutedEventData extends CallEventData {
}

export interface TransferInitiatedEventData extends CallEventData {
  transferTarget: string;
}

export interface TransferSucceededEventData extends CallEventData {
  transferTarget: string;
}

export interface TransferFailedEventData extends CallEventData {
  transferTarget: string;
  reason: string;
  statusCode?: number;
}

export interface AudioInputFailedEventData {
  error: string;
  timestamp: number;
}

export interface AudioContextFailedEventData {
  error: string;
  timestamp: number;
}

export interface AudioProcessingFailedEventData {
  error: string;
  timestamp: number;
}

export enum ErrorCode {
  INVALID_CONFIG = 'INVALID_CONFIG',
  INVALID_URI = 'INVALID_URI',
  INVALID_STATE = 'INVALID_STATE',
  CALL_IN_PROGRESS = 'CALL_IN_PROGRESS',
  NO_ACTIVE_CALL = 'NO_ACTIVE_CALL',
  REGISTRATION_FAILED = 'REGISTRATION_FAILED',
  CALL_FAILED = 'CALL_FAILED',
  OPERATION_FAILED = 'OPERATION_FAILED',
  SDK_DISPOSED = 'SDK_DISPOSED',
  SDK_NOT_INITIALIZED = 'SDK_NOT_INITIALIZED',
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  PERMISSION_DENIED = 'PERMISSION_DENIED'
}

export interface SdkError {
  code: ErrorCode;
  message: string;
  details?: any;
  timestamp: number;
}

export class CallSDKError extends Error {
  public readonly code: ErrorCode;
  public readonly details?: any;
  public readonly timestamp: number;

  constructor(code: ErrorCode, message: string, details?: any) {
    super(message);
    this.name = 'CallSDKError';
    this.code = code;
    this.details = details;
    this.timestamp = Date.now();
    Object.setPrototypeOf(this, CallSDKError.prototype);
  }

  toJSON(): SdkError {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      timestamp: this.timestamp
    };
  }
}