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