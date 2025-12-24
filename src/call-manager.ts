import { UserAgent, Inviter, InviterOptions, Session, Invitation } from 'sip.js';
import { v7 as uuidv7 } from 'uuid';
import type { MakeCallOptions, CallSession, CallCreatedEventData, CallEndedEventData, CallFailedEventData, CallHeldEventData, CallResumedEventData, CallMutedEventData, CallUnmutedEventData } from './types';
import { CallState } from './enums';
import { EventEmitter } from './event-emitter';

export class CallManager extends EventEmitter {
  private userAgent: UserAgent | null = null;
  private currentCall: CallSession | null = null;
  private currentSession: Session | null = null;
  private defaultCallHeaders: string[] = [];
  private audioManager: any = null;

  setUserAgent(userAgent: UserAgent): void {
    this.userAgent = userAgent;
  }

  setAudioManager(audioManager: any): void {
    this.audioManager = audioManager;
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

    if (this.audioManager && !this.audioManager.hasValidInputStream()) {
      console.warn('No valid input stream available, call may not transmit audio');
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
      this.currentSession = inviter;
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

  async hangup(code?: number, phrase?: string): Promise<void> {
    if (!this.currentCall) {
      throw new Error('No active call to hangup');
    }

    if (!this.currentSession) {
      throw new Error('No active session to hangup');
    }

    try {
      if (this.currentCall.state === CallState.Ringing) {
        if (this.currentSession instanceof Inviter) {
          await this.currentSession.cancel({ statusCode: code, reasonPhrase: phrase });
        } else if (this.currentSession instanceof Invitation) {
          await this.currentSession.reject({ statusCode: code, reasonPhrase: phrase });
        } else {
          await this.currentSession.bye();
        }
      } else if (this.currentCall.state === CallState.Answered || this.currentCall.state === CallState.Held) {
        await this.currentSession.bye();
      } else {
        throw new Error(`Cannot hangup call in state: ${this.currentCall.state}`);
      }
    } catch (error) {
      throw new Error(`Failed to hangup call: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async hold(): Promise<void> {
    if (!this.currentCall) {
      throw new Error('No active call to hold');
    }

    if (!this.currentSession) {
      throw new Error('No active session to hold');
    }

    if (this.currentCall.state !== CallState.Answered) {
      throw new Error(`Cannot hold call in state: ${this.currentCall.state}. Call must be answered.`);
    }

    if (this.currentCall.isHeld) {
      throw new Error('Call is already on hold');
    }

    try {
      await this.currentSession.invite({
        sessionDescriptionHandlerModifiers: [
          (description) => {
            description.sdp = description.sdp?.replace(/a=sendrecv/g, 'a=sendonly');
            return Promise.resolve(description);
          }
        ]
      });
      
      this.currentCall.state = CallState.Held;
      this.currentCall.isHeld = true;

      const heldEventData: CallHeldEventData = {
        callId: this.currentCall.callId,
        targetUri: this.currentCall.targetUri,
        timestamp: Date.now()
      };
      this.emit('callHeld', heldEventData);
    } catch (error) {
      throw new Error(`Failed to hold call: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async unhold(): Promise<void> {
    if (!this.currentCall) {
      throw new Error('No active call to unhold');
    }

    if (!this.currentSession) {
      throw new Error('No active session to unhold');
    }

    if (this.currentCall.state !== CallState.Held) {
      throw new Error(`Cannot unhold call in state: ${this.currentCall.state}. Call must be held.`);
    }

    try {
      await this.currentSession.invite({
        sessionDescriptionHandlerModifiers: [
          (description) => {
            description.sdp = description.sdp?.replace(/a=sendonly/g, 'a=sendrecv');
            return Promise.resolve(description);
          }
        ]
      });
      
      this.currentCall.state = CallState.Answered;
      this.currentCall.isHeld = false;

      const resumedEventData: CallResumedEventData = {
        callId: this.currentCall.callId,
        targetUri: this.currentCall.targetUri,
        timestamp: Date.now()
      };
      this.emit('callResumed', resumedEventData);
    } catch (error) {
      throw new Error(`Failed to unhold call: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async mute(): Promise<void> {
    if (!this.currentCall) {
      throw new Error('No active call to mute');
    }

    if (!this.currentSession) {
      throw new Error('No active session to mute');
    }

    if (this.currentCall.state !== CallState.Answered && this.currentCall.state !== CallState.Held) {
      throw new Error(`Cannot mute call in state: ${this.currentCall.state}. Call must be active.`);
    }

    if (this.currentCall.isMuted) {
      throw new Error('Call is already muted');
    }

    try {
      const sessionDescriptionHandler = this.currentSession.sessionDescriptionHandler as any;
      if (sessionDescriptionHandler && sessionDescriptionHandler.peerConnection) {
        const senders = sessionDescriptionHandler.peerConnection.getSenders();
        const audioSender = senders.find((sender: any) => 
          sender.track && sender.track.kind === 'audio'
        );
        
        if (audioSender && audioSender.track) {
          audioSender.track.enabled = false;
        }
      }

      this.currentCall.isMuted = true;

      const mutedEventData: CallMutedEventData = {
        callId: this.currentCall.callId,
        targetUri: this.currentCall.targetUri,
        timestamp: Date.now()
      };
      this.emit('callMuted', mutedEventData);
    } catch (error) {
      throw new Error(`Failed to mute call: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async unmute(): Promise<void> {
    if (!this.currentCall) {
      throw new Error('No active call to unmute');
    }

    if (!this.currentSession) {
      throw new Error('No active session to unmute');
    }

    if (this.currentCall.state !== CallState.Answered && this.currentCall.state !== CallState.Held) {
      throw new Error(`Cannot unmute call in state: ${this.currentCall.state}. Call must be active.`);
    }

    if (!this.currentCall.isMuted) {
      throw new Error('Call is not muted');
    }

    try {
      const sessionDescriptionHandler = this.currentSession.sessionDescriptionHandler as any;
      if (sessionDescriptionHandler && sessionDescriptionHandler.peerConnection) {
        const senders = sessionDescriptionHandler.peerConnection.getSenders();
        const audioSender = senders.find((sender: any) => 
          sender.track && sender.track.kind === 'audio'
        );
        
        if (audioSender && audioSender.track) {
          audioSender.track.enabled = true;
        }
      }

      this.currentCall.isMuted = false;

      const unmutedEventData: CallUnmutedEventData = {
        callId: this.currentCall.callId,
        targetUri: this.currentCall.targetUri,
        timestamp: Date.now()
      };
      this.emit('callUnmuted', unmutedEventData);
    } catch (error) {
      throw new Error(`Failed to unmute call: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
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
          this.setupRemoteAudio(inviter);
          this.emit('callAnswered', {
            callId: callSession.callId,
            targetUri: callSession.targetUri,
            timestamp: Date.now()
          });
          break;
        case 'Terminated':
          callSession.state = CallState.Ended;
          callSession.endTime = Date.now();
          this.cleanupRemoteAudio();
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
          this.currentSession = null;
          break;
      }
    });
  }

  private setupRemoteAudio(session: Session): void {
    if (!this.audioManager) {
      console.warn('AudioManager not available, using default SIP.js audio handling');
      this.setupDefaultAudio(session);
      return;
    }

    try {
      const sessionDescriptionHandler = session.sessionDescriptionHandler as any;
      if (sessionDescriptionHandler && sessionDescriptionHandler.peerConnection) {
        const peerConnection = sessionDescriptionHandler.peerConnection;
        console.log('Setting up remote audio, peer connection state:', peerConnection.connectionState);
        
        const remoteStream = new MediaStream();
        const receivers = peerConnection.getReceivers();
        
        console.log('Found receivers:', receivers.length);
        
        receivers.forEach((receiver: RTCRtpReceiver) => {
          if (receiver.track && receiver.track.kind === 'audio') {
            console.log('Adding remote audio track:', receiver.track.id);
            remoteStream.addTrack(receiver.track);
          }
        });

        if (remoteStream.getTracks().length > 0) {
          console.log('Connecting remote audio with', remoteStream.getTracks().length, 'tracks');
          this.audioManager.connectRemoteAudio(remoteStream).catch((error: Error) => {
            console.error('Failed to connect remote audio, falling back to default:', error);
            this.setupDefaultAudio(session);
          });
        } else {
          console.warn('No remote audio tracks found, setting up track listener');
          
          peerConnection.addEventListener('track', (event: RTCTrackEvent) => {
            console.log('Track event received:', event.track.kind);
            if (event.track.kind === 'audio') {
              const stream = new MediaStream([event.track]);
              this.audioManager.connectRemoteAudio(stream).catch((error: Error) => {
                console.error('Failed to connect remote audio from track event:', error);
                this.setupDefaultAudio(session);
              });
            }
          });
        }
      } else {
        console.warn('No peer connection available, using default audio');
        this.setupDefaultAudio(session);
      }
    } catch (error) {
      console.error('Error setting up remote audio, falling back to default:', error);
      this.setupDefaultAudio(session);
    }
  }

  private setupDefaultAudio(session: Session): void {
    try {
      const sessionDescriptionHandler = session.sessionDescriptionHandler as any;
      if (sessionDescriptionHandler && sessionDescriptionHandler.peerConnection) {
        const remoteStream = new MediaStream();
        const receivers = sessionDescriptionHandler.peerConnection.getReceivers();
        
        receivers.forEach((receiver: RTCRtpReceiver) => {
          if (receiver.track && receiver.track.kind === 'audio') {
            remoteStream.addTrack(receiver.track);
          }
        });

        if (remoteStream.getTracks().length > 0) {
          const audioElement = document.createElement('audio');
          audioElement.srcObject = remoteStream;
          audioElement.autoplay = true;
          audioElement.volume = 1.0;
          document.body.appendChild(audioElement);
          
          audioElement.play().catch(error => {
            console.error('Failed to play default audio:', error);
          });
        }
      }
    } catch (error) {
      console.error('Error setting up default audio:', error);
    }
  }

  private cleanupRemoteAudio(): void {
    if (this.audioManager) {
      this.audioManager.disconnectRemoteAudio();
    }
  }

  dispose(): void {
    this.cleanupRemoteAudio();
    
    if (this.currentCall && this.currentCall.state !== CallState.Ended) {
      this.currentCall.state = CallState.Ended;
      this.currentCall.endTime = Date.now();
    }
    
    this.currentCall = null;
    this.currentSession = null;
    this.userAgent = null;
    this.audioManager = null;
    this.defaultCallHeaders = [];
  }
}