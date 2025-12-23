import { UserAgent, Inviter, InviterOptions } from 'sip.js';
import { v7 as uuidv7 } from 'uuid';
import type { MakeCallOptions, CallSession, CallCreatedEventData, CallEndedEventData, CallFailedEventData } from './types';
import { CallState } from './enums';
import { EventEmitter } from './event-emitter';

export class CallManager extends EventEmitter {
  private userAgent: UserAgent | null = null;
  private currentCall: CallSession | null = null;
  private defaultCallHeaders: string[] = [];

  constructor() {
    super();
  }

  setUserAgent(userAgent: UserAgent): void {
    this.userAgent = userAgent;
  }

  async makeCall(targetUri: string, options: MakeCallOptions = {}): Promise<CallSession> {
    if (!this.userAgent) {
      throw new Error('UserAgent not initialized');
    }

    if (this.currentCall && this.currentCall.state !== CallState.Ended) {
      throw new Error('Call already in progress');
    }

    if (!this.isValidUri(targetUri)) {
      throw new Error('Invalid URI format');
    }

    const callId = options.callId || this.generateCallId();
    const callHeaders = this.buildCallHeaders(options);
    const targetURI = UserAgent.makeURI(targetUri);
    
    if (!targetURI) {
      throw new Error('Invalid target URI');
    }

    const inviterOptions = {
      extraHeaders: callHeaders,
      sessionDescriptionHandlerOptions: {
        constraints: {
          audio: true,
          video: false
        }
      },
      params: { callId }
    } as InviterOptions;

    const timeNow = Date.now();
    const callSession: CallSession = {
      callId,
      targetUri,
      state: CallState.Created,
      direction: 'outbound',
      startTime: timeNow,
      isMuted: false,
      isHeld: false
    };

    this.currentCall = callSession;

    const eventData: CallCreatedEventData = {
      callId,
      targetUri,
      direction: 'outbound',
      timestamp: timeNow,
    };
    this.emit('callCreated', eventData);

    try {
      const inviter = new Inviter(this.userAgent, targetURI, inviterOptions);
      this.setupInviterEventHandlers(inviter, callSession);
      await inviter.invite();
      return callSession;
    } catch (error) {
      this.currentCall = null;
      const failedEventData: CallFailedEventData = {
        callId,
        targetUri,
        timestamp: Date.now(),
        error: error instanceof Error ? error.message : 'Unknown error'
      };
      this.emit('callFailed', failedEventData);
      throw error;
    }
  }

  getCurrentCall(): CallSession | null {
    return this.currentCall;
  }

  private generateCallId(): string {
    return uuidv7();
  }

  private isValidUri(uri: string): boolean {
    const sipUriPattern = /^sips?:[^@]+@[^@]+$/;
    const phonePattern = /^\+?[\d\s\-\(\)]+$/;
    return sipUriPattern.test(uri) || phonePattern.test(uri);
  }

  private buildCallHeaders(options: MakeCallOptions): string[] {
    const headers: string[] = [...this.defaultCallHeaders];

    if (options.did) headers.push(`X-DID: ${options.did}`);
    if (options.trace) headers.push(`X-TS: ${Date.now()}`);

    if (options.businessVars) {
      const entries = Object.entries(options.businessVars).slice(0, 5);
      entries.forEach(([key, value], index) => {
        headers.push(`X-Var${index + 1}: ${key}=${value}`);
      });
    }

    return headers;
  }

  private setupInviterEventHandlers(inviter: Inviter, callSession: CallSession): void {
    inviter.stateChange.addListener((state) => {
      switch (state) {
        case 'Establishing':
          callSession.state = CallState.Ringing;
          this.emit('callRinging', {
            callId: callSession.callId,
            targetUri: callSession.targetUri,
            timestamp: Date.now()
          });
          break;
        case 'Established':
          callSession.state = CallState.Answered;
          callSession.answerTime = Date.now();
          this.emit('callAnswered', {
            callId: callSession.callId,
            targetUri: callSession.targetUri,
            timestamp: Date.now()
          });
          break;
        case 'Terminated':
          callSession.state = CallState.Ended;
          callSession.endTime = Date.now();
          const duration = callSession.answerTime ? 
            callSession.endTime - callSession.answerTime : undefined;
          
          const endedEventData: CallEndedEventData = {
            callId: callSession.callId,
            targetUri: callSession.targetUri,
            timestamp: Date.now(),
            duration
          };
          this.emit('callEnded', endedEventData);
          this.currentCall = null;
          break;
      }
    });
  }

  dispose(): void {
    if (this.currentCall && this.currentCall.state !== CallState.Ended) {
      this.currentCall.state = CallState.Ended;
      this.currentCall.endTime = Date.now();
    }
    
    this.currentCall = null;
    this.userAgent = null;
    this.defaultCallHeaders = [];
  }
}