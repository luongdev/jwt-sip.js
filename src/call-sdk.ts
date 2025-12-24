import type { CallSDKConfig, MakeCallOptions, CallSession, SdkState, RegistrationOptions } from './types';
import { ConfigManager } from './config-manager';
import { RegistrationManager } from './registration-manager';
import { CallManager } from './call-manager';
import { AudioManager } from './audio-manager';
import { EventEmitter } from './event-emitter';
import { UserAgent } from 'sip.js';

export class CallSDK extends EventEmitter {
  private static instance: CallSDK | null = null;
  private configManager: ConfigManager;
  private registrationManager: RegistrationManager;
  private callManager: CallManager;
  private audioManager: AudioManager;
  private userAgent: UserAgent | null = null;
  private isInitialized = false;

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

    if (config && !CallSDK.instance.isInitialized) {
      const validation = CallSDK.instance.configManager.setConfig(config);
      if (!validation.isValid) {
        throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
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
    if (!this.isInitialized) {
      throw new Error('SDK not initialized. Call getInstance() with config first.');
    }
    
    if (!this.userAgent) {
      throw new Error('UserAgent not initialized');
    }

    return this.registrationManager.register(extension, domain, token);
  }

  updateToken(token: string): void {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    this.registrationManager.updateToken(token);
  }

  async unregister(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.registrationManager.unregister();
  }

  async makeCall(targetUri: string, options?: MakeCallOptions): Promise<CallSession> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.callManager.makeCall(targetUri, options);
  }

  async hangup(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.callManager.hangup();
  }

  async hold(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.callManager.hold();
  }

  async unhold(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.callManager.unhold();
  }

  async mute(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.callManager.mute();
  }

  async unmute(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.callManager.unmute();
  }

  async updateInputStream(newStream: MediaStream): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.audioManager.updateInputStream(newStream);
  }

  getInputStream(): MediaStream | null {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.audioManager.getInputStream();
  }

  getAudioContext(): AudioContext | null {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.audioManager.getAudioContext();
  }

  setInputVolume(volume: number): void {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    this.audioManager.setInputVolume(volume);
  }

  setOutputVolume(volume: number): void {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    this.audioManager.setOutputVolume(volume);
  }

  getInputVolume(): number {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.audioManager.getInputVolume();
  }

  getOutputVolume(): number {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    
    return this.audioManager.getOutputVolume();
  }

  hasValidInputStream(): boolean {
    if (!this.isInitialized) {
      return false;
    }
    
    return this.audioManager.hasValidInputStream();
  }

  getInputStreamTracks(): MediaStreamTrack[] {
    if (!this.isInitialized) {
      return [];
    }
    
    return this.audioManager.getInputStreamTracks();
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

  private setupEventForwarding(): void {
    this.callManager.on('callCreated', (data) => this.emit('callCreated', data));
    this.callManager.on('callRinging', (data) => this.emit('callRinging', data));
    this.callManager.on('callAnswered', (data) => this.emit('callAnswered', data));
    this.callManager.on('callEnded', (data) => this.emit('callEnded', data));
    this.callManager.on('callFailed', (data) => this.emit('callFailed', data));
    this.callManager.on('callHeld', (data) => this.emit('callHeld', data));
    this.callManager.on('callResumed', (data) => this.emit('callResumed', data));
    this.callManager.on('callMuted', (data) => this.emit('callMuted', data));
    this.callManager.on('callUnmuted', (data) => this.emit('callUnmuted', data));
    
    this.audioManager.on('audioInputFailed', (data) => this.emit('audioInputFailed', data));
    this.audioManager.on('audioContextFailed', (data) => this.emit('audioContextFailed', data));
    this.audioManager.on('audioProcessingFailed', (data) => this.emit('audioProcessingFailed', data));
  }

  private async initializeAudio(config: CallSDKConfig): Promise<void> {
    try {
      await this.audioManager.initialize(config.audioInputStream, config.audioContext);
    } catch (error) {
      console.warn('Audio initialization failed:', error);
    }
  }

  private initializeUserAgent(config: CallSDKConfig): void {
    try {
      const serverHostname = new URL(config.serverUrl).hostname;
      
      const customMediaStreamFactory = (constraints: MediaStreamConstraints): Promise<MediaStream> => {
        console.log('Custom MediaStreamFactory called with constraints:', constraints);
        
        if (!constraints.audio && !constraints.video) {
          return Promise.resolve(new MediaStream());
        }
        
        const inputStream = this.audioManager.getInputStream();
        if (inputStream && inputStream.getTracks().length > 0) {
          console.log('Using AudioManager input stream with', inputStream.getTracks().length, 'tracks');
          return Promise.resolve(inputStream);
        }
        
        console.warn('No input stream available from AudioManager, falling back to getUserMedia');
        if (navigator.mediaDevices === undefined) {
          return Promise.reject(new Error('Media devices not available in insecure contexts.'));
        }
        
        return navigator.mediaDevices.getUserMedia(constraints);
      };
      
      this.userAgent = new UserAgent({
        uri: UserAgent.makeURI(`sip:transport@${serverHostname}`),
        transportOptions: {
          server: config.serverUrl
        },
        logLevel: (config.logLevel as any) || 'warn',
        sessionDescriptionHandlerFactory: (session: any, options?: any) => {
          const SessionDescriptionHandler = (window as any).SIP.Web.SessionDescriptionHandler;
          return new SessionDescriptionHandler(
            session.userAgent.getLogger('sip.SessionDescriptionHandler'),
            customMediaStreamFactory,
            options
          );
        },
        delegate: {
          onConnect: () => {
            console.log('UserAgent connected');
          },
          onDisconnect: (error?: Error) => {
            console.log('UserAgent disconnected', error);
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
      await this.userAgent.stop();
      this.userAgent = null;
    }
    
    this.isInitialized = false;
    CallSDK.instance = null;
  }
}