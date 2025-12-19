import type { CallSDKConfig, MakeCallOptions, CallSession } from './types.js';
import { ConfigManager } from './config-manager.js';
import { RegistrationState } from './enums.js';

export class CallSDK {
  private static instance: CallSDK | null = null;
  private configManager: ConfigManager;
  private isInitialized = false;

  private constructor() {
    this.configManager = new ConfigManager();
  }

  static getInstance(config?: CallSDKConfig): CallSDK {
    if (!CallSDK.instance) {
      CallSDK.instance = new CallSDK();
    }

    if (config && !CallSDK.instance.isInitialized) {
      const validation = CallSDK.instance.configManager.setConfig(config);
      if (!validation.isValid) {
        throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
      }
      CallSDK.instance.isInitialized = true;
    }

    return CallSDK.instance;
  }

  async register(_extension: string, _domain: string, _token: string): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized. Call getInstance() with config first.');
    }
    // TODO: Implement registration logic
    throw new Error('Registration not yet implemented');
  }

  updateToken(_token: string): void {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    // TODO: Implement token update logic
    throw new Error('Token update not yet implemented');
  }

  async makeCall(_targetUri: string, _options?: MakeCallOptions): Promise<CallSession> {
    if (!this.isInitialized) {
      throw new Error('SDK not initialized');
    }
    // TODO: Implement call logic
    throw new Error('makeCall not yet implemented');
  }

  getState() {
    return {
      isInitialized: this.isInitialized,
      isRegistered: false, // TODO: Implement registration state
      currentCall: null, // TODO: Implement call tracking
      registrationState: RegistrationState.Unregistered
    };
  }

  getConfig(): CallSDKConfig | null {
    return this.configManager.getConfig();
  }
}