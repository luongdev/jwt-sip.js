export interface CallSDKConfig {
  serverUrl: string;
  appId: string;
  secret: string;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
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