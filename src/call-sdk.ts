import type { CallSDKConfig, MakeCallOptions, CallSession, SdkState, RegistrationOptions } from './types';
import { ConfigManager } from './config-manager';
import { RegistrationManager } from './registration-manager';
import { CallManager } from './call-manager';
import { EventEmitter } from './event-emitter';
import { UserAgent } from 'sip.js';

export class CallSDK extends EventEmitter {
  private static instance: CallSDK | null = null;
  private configManager: ConfigManager;
  private registrationManager: RegistrationManager;
  private callManager: CallManager;
  private userAgent: UserAgent | null = null;
  private isInitialized = false;

  private constructor() {
    super();
    this.configManager = new ConfigManager();
    this.registrationManager = new RegistrationManager();
    this.callManager = new CallManager();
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
      
      CallSDK.instance.setupEventForwarding();
      
      CallSDK.instance.initializeUserAgent(config);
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
  }

  private initializeUserAgent(config: CallSDKConfig): void {
    try {
      const serverHostname = new URL(config.serverUrl).hostname;
      
      this.userAgent = new UserAgent({
        uri: UserAgent.makeURI(`sip:transport@${serverHostname}`),
        transportOptions: {
          server: config.serverUrl
        },
        logLevel: (config.logLevel as any) || 'warn',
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
    
    if (this.userAgent) {
      await this.userAgent.stop();
      this.userAgent = null;
    }
    
    this.isInitialized = false;
    CallSDK.instance = null;
  }
}