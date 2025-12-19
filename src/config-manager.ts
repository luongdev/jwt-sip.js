import type { CallSDKConfig, ValidationResult } from './types.js';

export class ConfigManager {
  private config: CallSDKConfig | null = null;

  validate(config: CallSDKConfig): ValidationResult {
    const errors: string[] = [];

    if (!config.serverUrl) {
      errors.push('serverUrl is required');
    } else if (!this.isValidWebSocketUrl(config.serverUrl)) {
      errors.push('serverUrl must be a valid WebSocket URL (ws:// or wss://)');
    }

    if (!config.appId) {
      errors.push('appId is required');
    } else if (typeof config.appId !== 'string' || config.appId.trim().length === 0) {
      errors.push('appId must be a non-empty string');
    }

    if (!config.secret) {
      errors.push('secret is required');
    } else if (typeof config.secret !== 'string' || config.secret.trim().length === 0) {
      errors.push('secret must be a non-empty string');
    }

    if (config.logLevel && !['debug', 'info', 'warn', 'error'].includes(config.logLevel)) {
      errors.push('logLevel must be one of: debug, info, warn, error');
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  getConfig(): CallSDKConfig | null {
    return this.config;
  }

  updateConfig(partial: Partial<CallSDKConfig>): void {
    if (this.config) {
      this.config = { ...this.config, ...partial };
    }
  }

  setConfig(config: CallSDKConfig): ValidationResult {
    const validation = this.validate(config);
    if (validation.isValid) {
      this.config = { ...config };
    }
    return validation;
  }

  private isValidWebSocketUrl(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'ws:' || parsed.protocol === 'wss:';
    } catch {
      return false;
    }
  }
}