import type { CallSDKConfig, MakeCallOptions, CallSession, SdkState, RegistrationOptions } from './types';
import { ConfigManager } from './config-manager';
import { RegistrationManager } from './registration-manager';
import { CallManager } from './call-manager';
import { AudioManager } from './audio-manager';
import { EventEmitter } from './event-emitter';
import { createMediaStreamFactory } from './media-stream-factory';
import { CallSDKError, ErrorCode } from './types';
import { Invitation, UserAgent } from 'sip.js';
import { 
  SessionDescriptionHandler, 
  defaultPeerConnectionConfiguration,
  SessionDescriptionHandlerConfiguration 
} from 'sip.js/lib/platform/web/session-description-handler';

export class CallSDK extends EventEmitter {
  private static instance: CallSDK | null = null;
  private configManager: ConfigManager;
  private registrationManager: RegistrationManager;
  private callManager: CallManager;
  private audioManager: AudioManager;
  private userAgent: UserAgent | null = null;
  private isInitialized = false;
  private isDisposed = false;

  private pendingInvitation: any = null;

  private constructor() {
    super();
    this.configManager = new ConfigManager();
    this.registrationManager = new RegistrationManager();
    this.callManager = new CallManager();
    this.audioManager = new AudioManager();
  }

  static getInstance(config?: CallSDKConfig, registrationOptions?: RegistrationOptions): CallSDK {
    if (!CallSDK.instance) {
      CallSDK.instance = new CallSDK();
    }

    if (CallSDK.instance.isDisposed) {
      throw new CallSDKError(ErrorCode.SDK_DISPOSED, 'SDK has been disposed. Create a new instance.');
    }

    if (config && !CallSDK.instance.isInitialized) {
      const validation = CallSDK.instance.configManager.setConfig(config);
      if (!validation.isValid) {
        throw new CallSDKError(ErrorCode.INVALID_CONFIG, `Invalid configuration: ${validation.errors.join(', ')}`, { errors: validation.errors });
      }
      
      CallSDK.instance.registrationManager = new RegistrationManager(undefined, registrationOptions);
      CallSDK.instance.callManager = new CallManager();
      CallSDK.instance.audioManager = new AudioManager();
      
      CallSDK.instance.setupEventForwarding();
      
      CallSDK.instance.initializeUserAgent(config);
      CallSDK.instance.initializeAudio(config);
      CallSDK.instance.isInitialized = true;
    }

    return CallSDK.instance;
  }

  async register(extension: string, domain: string, token: string): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized. Call getInstance() with config first.');
    }
    
    if (!this.userAgent) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'UserAgent not initialized');
    }

    return this.registrationManager.register(extension, domain, token);
  }

  updateToken(token: string): void {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    this.registrationManager.updateToken(token);
  }

  async unregister(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.registrationManager.unregister();
  }

  async makeCall(targetUri: string, options?: MakeCallOptions): Promise<CallSession> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.makeCall(targetUri, options);
  }

  async hangup(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.hangup();
  }

  async hold(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.hold();
  }

  async unhold(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.unhold();
  }

  async mute(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.mute();
  }

  async unmute(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.unmute();
  }

  async blindTransfer(targetUri: string): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.callManager.blindTransfer(targetUri);
  }

  async acceptCall(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }

    if (!this.pendingInvitation) {
      throw new CallSDKError(ErrorCode.NO_ACTIVE_CALL, 'No pending incoming call');
    }

    try {
      const invitation = this.pendingInvitation;
      this.pendingInvitation = null;
      
      await invitation.accept({
        sessionDescriptionHandlerOptions: {
          constraints: {
            audio: true,
            video: false
          }
        }
      });
    } catch (error) {
      throw new CallSDKError(ErrorCode.OPERATION_FAILED, 'Failed to accept call', { originalError: error });
    }
  }

  async rejectCall(): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }

    if (!this.pendingInvitation) {
      throw new CallSDKError(ErrorCode.NO_ACTIVE_CALL, 'No pending incoming call');
    }

    try {
      await this.pendingInvitation.reject();
      this.pendingInvitation = null;
    } catch (error) {
      throw new CallSDKError(ErrorCode.OPERATION_FAILED, 'Failed to reject call', { originalError: error });
    }
  }

  async updateInputStream(_newStream: MediaStream): Promise<void> {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    console.warn('[CallSDK] updateInputStream is deprecated. Input streams are now created per call.');
  }

  getInputStream(): MediaStream | null {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    console.warn('[CallSDK] getInputStream is deprecated. Input streams are now created per call.');
    return null;
  }

  getRemoteAudioElement(): HTMLAudioElement | null {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.audioManager.getRemoteAudioElement();
  }

  setInputVolume(volume: number): void {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    this.audioManager.setInputVolume(volume);
  }

  setOutputVolume(volume: number): void {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    this.audioManager.setOutputVolume(volume);
  }

  getInputVolume(): number {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.audioManager.getInputVolume();
  }

  getOutputVolume(): number {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.audioManager.getOutputVolume();
  }

  setAudioDeviceId(deviceId: string): void {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    this.audioManager.setAudioDeviceId(deviceId);
  }

  getAudioDeviceId(): string | null {
    this.checkDisposed();
    if (!this.isInitialized) {
      throw new CallSDKError(ErrorCode.SDK_NOT_INITIALIZED, 'SDK not initialized');
    }
    
    return this.audioManager.getAudioDeviceId();
  }

  hasValidInputStream(): boolean {
    this.checkDisposed();
    if (!this.isInitialized) {
      return false;
    }
    
    return true;
  }

  getInputStreamTracks(): MediaStreamTrack[] {
    this.checkDisposed();
    if (!this.isInitialized) {
      return [];
    }
    
    console.warn('[CallSDK] getInputStreamTracks is deprecated. Input streams are now created per call.');
    return [];
  }

  getState(): SdkState {
    return {
      isInitialized: this.isInitialized,
      isRegistered: this.registrationManager.isRegistered(),
      currentCall: this.callManager.getCurrentCall(),
      registrationState: this.registrationManager.getRegistrationState()
    };
  }

  getConfig(): CallSDKConfig | null {
    return this.configManager.getConfig();
  }

  private checkDisposed(): void {
    if (this.isDisposed) {
      throw new CallSDKError(ErrorCode.SDK_DISPOSED, 'SDK has been disposed. Cannot perform operations on disposed SDK.');
    }
  }

  private handleIncomingCall(invitation: any): void {
    this.pendingInvitation = invitation;
    
    const autoAnswerHeader = invitation.request.getHeader('X-Auto-Answer');
    const callInfoHeader = invitation.request.getHeader('Call-Info');
    const alertInfoHeader = invitation.request.getHeader('Alert-Info');
    
    let shouldAutoAnswer = false;
    
    if (autoAnswerHeader && autoAnswerHeader.toLowerCase() === 'true') {
      shouldAutoAnswer = true;
      console.log('[CallSDK] Auto-answer detected via X-Auto-Answer header');
    }
    
    if (callInfoHeader && callInfoHeader.toLowerCase().includes('answer-after=0')) {
      shouldAutoAnswer = true;
      console.log('[CallSDK] Auto-answer detected via Call-Info header');
    }
    
    if (alertInfoHeader && alertInfoHeader.toLowerCase().includes('auto answer')) {
      shouldAutoAnswer = true;
      console.log('[CallSDK] Auto-answer detected via Alert-Info header');
    }
    
    this.callManager.handleIncomingInvitation(invitation);
    
    if (shouldAutoAnswer) {
      console.log('[CallSDK] Auto-answering incoming call');
      setTimeout(() => {
        this.acceptCall().catch(error => {
          console.error('[CallSDK] Auto-answer failed:', error);
        });
      }, 100);
    }
  }

  private setupEventForwarding(): void {
    this.registrationManager.on('registered', (data) => this.emit('registered', data));
    this.registrationManager.on('unregistered', (data) => this.emit('unregistered', data));
    this.registrationManager.on('registrationForbidden', (data) => this.emit('registrationForbidden', data));
    this.registrationManager.on('registrationFailed', (data) => this.emit('registrationFailed', data));
    
    this.callManager.on('callCreated', (data) => this.emit('callCreated', data));
    this.callManager.on('callRinging', (data) => this.emit('callRinging', data));
    this.callManager.on('callAnswered', (data) => this.emit('callAnswered', data));
    this.callManager.on('callEnded', (data) => this.emit('callEnded', data));
    this.callManager.on('callFailed', (data) => this.emit('callFailed', data));
    this.callManager.on('callHeld', (data) => this.emit('callHeld', data));
    this.callManager.on('callResumed', (data) => this.emit('callResumed', data));
    this.callManager.on('callMuted', (data) => this.emit('callMuted', data));
    this.callManager.on('callUnmuted', (data) => this.emit('callUnmuted', data));
    this.callManager.on('transferInitiated', (data) => this.emit('transferInitiated', data));
    this.callManager.on('transferSucceeded', (data) => this.emit('transferSucceeded', data));
    this.callManager.on('transferFailed', (data) => this.emit('transferFailed', data));
    
    this.audioManager.on('audioInputFailed', (data) => this.emit('audioInputFailed', data));
    this.audioManager.on('audioProcessingFailed', (data) => this.emit('audioProcessingFailed', data));
  }

  private async initializeAudio(config: CallSDKConfig): Promise<void> {
    try {
      await this.audioManager.initialize(config.audioDeviceId, config.remoteAudioElement);
    } catch (error) {
      console.warn('Audio initialization failed:', error);
    }
  }

  private initializeUserAgent(config: CallSDKConfig): void {
    try {
      const serverHostname = new URL(config.serverUrl).hostname;
      const mediaStreamFactory = createMediaStreamFactory(this.audioManager);
      
      this.userAgent = new UserAgent({
        uri: UserAgent.makeURI(`sip:transport@${serverHostname}`),
        transportOptions: {
          server: config.serverUrl
        },
        logLevel: (config.logLevel as any) || 'warn',
        sessionDescriptionHandlerFactory: (session: any, options?: any) => {
          const iceGatheringTimeout = options?.iceGatheringTimeout !== undefined ? options.iceGatheringTimeout : 5000;
          const sessionDescriptionHandlerConfiguration: SessionDescriptionHandlerConfiguration = {
            iceGatheringTimeout,
            peerConnectionConfiguration: {
              ...defaultPeerConnectionConfiguration(),
              ...options?.peerConnectionConfiguration
            }
          };
          
          return new SessionDescriptionHandler(
            session.userAgent.getLogger('sip.SessionDescriptionHandler'),
            mediaStreamFactory,
            sessionDescriptionHandlerConfiguration
          );
        },
        delegate: {
          onConnect: () => {
            this.emit('connected', { timestamp: Date.now() });
          },
          onDisconnect: (error?: Error) => {
            this.emit('disconnected', { 
              timestamp: Date.now(),
              error: error?.message 
            });
          },
          onInvite: (invitation: Invitation) => {
            this.handleIncomingCall(invitation);
          }
        },
      });

      this.registrationManager.setUserAgent(this.userAgent);
      this.callManager.setUserAgent(this.userAgent);
      this.callManager.setAudioManager(this.audioManager);
      
      this.userAgent.start().catch(error => {
        console.error('Failed to start UserAgent:', error);
      });
      
    } catch (error) {
      throw new Error(`Failed to initialize UserAgent: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async dispose(): Promise<void> {
    if (this.isDisposed) {
      console.warn('SDK already disposed');
      return;
    }

    try {
      if (this.callManager && this.callManager.getCurrentCall()) {
        try {
          await this.callManager.hangup();
        } catch (error) {
          console.warn('Failed to hangup active call during dispose:', error);
        }
      }

      if (this.registrationManager && this.registrationManager.isRegistered()) {
        try {
          await this.registrationManager.unregister();
        } catch (error) {
          console.warn('Failed to unregister during dispose:', error);
        }
      }

      if (this.registrationManager) {
        this.registrationManager.dispose();
      }
      
      if (this.callManager) {
        this.callManager.dispose();
      }
      
      if (this.audioManager) {
        this.audioManager.dispose();
      }
      
      if (this.userAgent) {
        try {
          await this.userAgent.stop();
        } catch (error) {
          console.warn('Failed to stop UserAgent during dispose:', error);
        }
        this.userAgent = null;
      }

      this.removeAllListeners();
      
      this.isInitialized = false;
      this.isDisposed = true;
      
      this.emit('disposed', { timestamp: Date.now() });
      
      CallSDK.instance = null;
    } catch (error) {
      console.error('Error during SDK disposal:', error);
      throw new CallSDKError(ErrorCode.OPERATION_FAILED, 'Failed to dispose SDK', { originalError: error });
    }
  }
}