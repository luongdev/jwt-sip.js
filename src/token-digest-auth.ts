import { UserAgent } from 'sip.js';
import { DigestAuthentication, OutgoingRequestMessage } from 'sip.js/lib/core';

export class TokenDigestAuth extends DigestAuthentication {
  
  private readonly _tokenProvider: () => string;

  constructor(ua: UserAgent, tokenProvider: () => string) {
    super(
        ua.getLoggerFactory(), 
        ua.configuration.authorizationHa1, 
        ua.configuration.authorizationUsername, 
        ua.configuration.authorizationPassword,
    );
    this._tokenProvider = tokenProvider;
    (ua.userAgentCore.configuration as any).authenticationFactory = () => this;
  }

  authenticate(request: OutgoingRequestMessage, challenge: any, body?: string): boolean {
    const token = this._tokenProvider();
    console.log('No nhay vao day roi: ', { request, challenge, body, token })
    const tokenHeader = `X-Token: ${token}`;
    const tokenIndex = request.extraHeaders.findIndex(h => h.startsWith('X-Token:'));
    
    if (tokenIndex >= 0) {
      request.extraHeaders[tokenIndex] = tokenHeader;
    } else {
      request.extraHeaders.push(tokenHeader);
    }

    return super.authenticate(request, challenge, body);
  }
}