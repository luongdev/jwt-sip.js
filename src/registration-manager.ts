import { UserAgent, Registerer, RegistererOptions, URI } from 'sip.js';
import { v7 as uuidv7 } from 'uuid';
import { RegistrationState } from './enums';
import type { JwtPayload, RegistrationOptions } from './types';
import { TokenDigestAuth } from './token-digest-auth';
import { EventEmitter } from './event-emitter';

export class RegistrationManager extends EventEmitter {
  private userAgent: UserAgent | null = null;
  private registerer: Registerer | null = null;
  private registrationState: RegistrationState = RegistrationState.Unregistered;
  private registrationHeaders: string[] = [];
  private currentExtension: string | null = null;
  private currentDomain: string | null = null;
  private currentToken: string | null = null;
  private options: RegistrationOptions;

  constructor(userAgent?: UserAgent, options?: RegistrationOptions) {
    super();
    this.userAgent = userAgent || null;
    this.options = options || {};
  }

  setUserAgent(userAgent: UserAgent): void {
    this.userAgent = userAgent;
  }

  async register(extension: string, domain: string, token: string): Promise<void> {
    if (!this.userAgent) {
      throw new Error('UserAgent not initialized. Cannot register without UserAgent.');
    }

    if (!extension || !domain || !token) {
      throw new Error('Extension, domain, and token are required for registration');
    }

    const payload = this.validateJwtToken(token);
    if (!payload) {
      this.emitRegistrationForbiddenEvent();
      throw new Error('Invalid JWT token format');
    }

    const sipCallId = uuidv7();

    try {
      this.currentExtension = extension;
      this.currentDomain = domain;
      this.currentToken = token;

      this.updateConfigs();      
      this.registrationState = RegistrationState.Registering;

      const sipUri = UserAgent.makeURI(`sip:${extension}@${domain}`);
      
      if (this.registerer) {
        await this.registerer.dispose();
      }

      const registererOptions = {
        extraHeaders: this.registrationHeaders,
        expires: this.options.expires,
        params: { 
          callId: sipCallId,
          fromUri: sipUri,
          toUri: sipUri,
        }
      } as RegistererOptions;

      this.registerer = new Registerer(this.userAgent, registererOptions);
      this.setupRegistererEventHandlers();

      await this.registerer.register();
    } catch (error) {
      this.registrationState = RegistrationState.Failed;
      this.emitRegistrationFailedEvent();
      throw new Error(`Registration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async unregister(): Promise<void> {
    if (!this.registerer) {
      return;
    }

    try {
      await this.registerer.unregister();
      this.registrationState = RegistrationState.Unregistered;
      this.emit('unregistered', {
        timestamp: Date.now()
      });
    } catch (error) {
      throw new Error(`Unregistration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  updateToken(token: string): void {
    if (!token) {
      throw new Error('Token is required for update');
    }

    const payload = this.validateJwtToken(token);
    if (!payload) {
      throw new Error('Invalid JWT token format');
    }

    this.currentToken = token;

    if (this.registerer && this.isRegistered()) {      
      this.registerer.register().catch(error => {
        console.error('Failed to re-register with new token:', error);
        this.registrationState = RegistrationState.Failed;
        this.emitRegistrationFailedEvent();
      });
    }
  }

  isRegistered(): boolean {
    return this.registrationState === RegistrationState.Registered;
  }

  getRegistrationState(): RegistrationState {
    return this.registrationState;
  }

  getCurrentRegistration(): { extension: string | null; domain: string | null; token: string | null } {
    return {
      extension: this.currentExtension,
      domain: this.currentDomain,
      token: this.currentToken
    };
  }

  private updateConfigs(extension?: string, domain?: string, token?: string): void {
    if (!this.userAgent) {
      return;
    }

    this.currentExtension = extension?.length ? extension : this.currentExtension;
    this.currentDomain = domain?.length ? domain : this.currentDomain;
    this.currentToken = token?.length ? token : this.currentToken;

    if (this.userAgent?.['options']) {
      const ruri = UserAgent.makeURI(`sip:${this.currentExtension}@${this.currentDomain}`);;
      this.userAgent['options'].authorizationUsername = this.currentExtension;
      this.userAgent['options'].displayName = this.currentExtension;
      this.userAgent['options'].viaHost = this.currentDomain;
      this.userAgent['options'].uri = ruri;

      if (this.userAgent?.['userAgentCore']?.['configuration']) {
        this.userAgent['userAgentCore']['configuration'].aor = ruri!;
        this.userAgent['userAgentCore']['configuration'].viaHost = this.currentDomain!;
        const transport = this.userAgent.transport.protocol.toLowerCase();
        this.userAgent['userAgentCore']['configuration'].contact.uri = 
          new URI('sip', this.currentExtension!, this.currentDomain!, undefined, { transport });
      }

      // @ts-ignore
      const coreConfig = this.userAgent['userAgentCore']?.['configuration'] as any;
      // @ts-ignore
      // HACK Authenticate using JWT
      coreConfig.authenticationFactory = () => new TokenDigestAuth(this.userAgent, () => this.currentToken);
    }
  }

  private setupRegistererEventHandlers(): void {
    if (!this.registerer) return;

    this.registerer.stateChange.addListener((newState) => {
      switch (newState) {
        case 'Registered':
          this.registrationState = RegistrationState.Registered;
          this.emitRegisteredEvent();
          break;
        case 'Unregistered':
          this.registrationState = RegistrationState.Unregistered;
          break;
        case 'Terminated':
          this.registrationState = RegistrationState.Failed;
          this.emitRegistrationFailedEvent();
          break;
      }
    });

    (this.registerer as any).receiveResponse = (response: any) => {
      if (response.statusCode === 403) {
        this.registrationState = RegistrationState.Failed;
        this.emitRegistrationForbiddenEvent();
      } else if (response.statusCode >= 400) {
        this.registrationState = RegistrationState.Failed;
        this.emitRegistrationFailedEvent();
      }
    };
  }

  private emitRegisteredEvent(): void {
    this.emit('registered', {
      timestamp: Date.now(),
      expires: this.options.expires || 3600
    });
  }

  private emitRegistrationForbiddenEvent(): void {
    this.emit('registrationForbidden', {
      statusCode: 403,
      reason: 'Forbidden',
      timestamp: Date.now()
    });
  }

  private emitRegistrationFailedEvent(): void {
    this.emit('registrationFailed', {
      statusCode: 500,
      reason: 'Registration failed',
      timestamp: Date.now()
    });
  }

  private validateJwtToken(token: string): JwtPayload | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return null;
      }

      const payload = JSON.parse(atob(parts[1]));
      
      if (!payload.exp || !payload.iat) {
        return null;
      }

      return payload as JwtPayload;
    } catch (error) {
      console.warn('JWT token validation failed:', error);
      return null;
    }
  }

  dispose(): void {
    if (this.registerer) {
      this.registerer.dispose();
      this.registerer = null;
    }
    
    this.registrationState = RegistrationState.Unregistered;
    this.registrationHeaders = [];
    this.currentExtension = null;
    this.currentDomain = null;
    this.currentToken = null;
  }
}