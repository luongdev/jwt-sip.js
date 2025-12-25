import { EventEmitter } from './event-emitter';
import type { AudioInputFailedEventData, AudioProcessingFailedEventData } from './types';

export class AudioManager extends EventEmitter {
  private audioDeviceId: string | null = null;
  private silentAudioElement: HTMLAudioElement | null = null;
  private remoteAudioElement: HTMLAudioElement | null = null;
  private isCustomRemoteAudioElement = false;
  private isInitialized = false;
  private outputVolume = 1.0;
  private inputVolume = 1.0;

  async initialize(audioDeviceId?: string, customRemoteAudioElement?: HTMLAudioElement): Promise<void> {
    try {
      this.audioDeviceId = audioDeviceId || null;
      this.setupRemoteAudioElement(customRemoteAudioElement);
      this.startSilentAudio();
      this.isInitialized = true;
    } catch (error) {
      throw new Error(`Failed to initialize AudioManager: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private setupRemoteAudioElement(customElement?: HTMLAudioElement): void {
    if (customElement) {
      this.isCustomRemoteAudioElement = true;
      this.remoteAudioElement = customElement;
      console.log('[AudioManager] Using custom audio element for remote audio');
    } else {
      this.isCustomRemoteAudioElement = false;
      this.remoteAudioElement = document.createElement('audio');
      this.remoteAudioElement.autoplay = true;
      this.remoteAudioElement.volume = this.outputVolume;
      document.body.appendChild(this.remoteAudioElement);
      console.log('[AudioManager] Created new audio element for remote audio');
    }
  }

  private startSilentAudio(): void {
    try {
      this.silentAudioElement = document.createElement('audio');
      this.silentAudioElement.loop = true;
      this.silentAudioElement.autoplay = true;
      this.silentAudioElement.volume = 0.001;
      this.silentAudioElement.src = 
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      
      document.body.appendChild(this.silentAudioElement);
      
      this.silentAudioElement.addEventListener('pause', () => {
        console.warn('[AudioManager] Silent audio paused unexpectedly');
      });
      
      this.silentAudioElement.addEventListener('ended', () => {
        console.warn('[AudioManager] Silent audio ended unexpectedly');
      });
      
      this.silentAudioElement.play().catch(console.error);
          } catch (error) {
      console.warn('[AudioManager] Failed to setup silent audio:', error);
    }
  }

  async getInputStreamForCall(customInputStream?: MediaStream): Promise<MediaStream> {
    try {
      if (customInputStream) {
        const audioTracks = customInputStream.getAudioTracks();
        if (audioTracks.length === 0) {
          throw new Error('Custom stream must contain at least one audio track');
        }
        
        const activeTracks = audioTracks.filter(track => track.readyState === 'live');
        if (activeTracks.length === 0) {
          console.warn('[AudioManager] Custom stream tracks are not active, falling back');
        } else {
          console.log('[AudioManager] Using custom input stream');
          return customInputStream;
        }
      }
      
      if (this.audioDeviceId) {
        console.log('[AudioManager] Getting audio from deviceId:', this.audioDeviceId);
        return await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: this.audioDeviceId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        });
      }
      
      console.log('[AudioManager] Getting default audio input');
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });
    } catch (error) {
      const failedEventData: AudioInputFailedEventData = {
        error: error instanceof Error ? error.message : 'Unknown audio input error',
        timestamp: Date.now()
      };
      this.emit('audioInputFailed', failedEventData);
      throw error;
    }
  }

  async connectRemoteAudio(remoteStream: MediaStream): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('AudioManager not properly initialized');
    }

    if (!this.remoteAudioElement) {
      throw new Error('Remote audio element not initialized');
    }

    console.log('[AudioManager] connectRemoteAudio called, stream tracks:', remoteStream.getTracks().length);

    try {
      this.remoteAudioElement.pause();
      this.remoteAudioElement.srcObject = null;
      this.remoteAudioElement.load();
      
      await new Promise(resolve => setTimeout(resolve, 50));
      
      this.remoteAudioElement.srcObject = remoteStream;
      this.remoteAudioElement.volume = this.outputVolume;
      
      await this.remoteAudioElement.play();
      
      console.log('[AudioManager] Remote audio connected and playing');
    } catch (error) {
      console.error('[AudioManager] connectRemoteAudio failed:', error);
      const failedEventData: AudioProcessingFailedEventData = {
        error: error instanceof Error ? error.message : 'Failed to connect remote audio',
        timestamp: Date.now()
      };
      this.emit('audioProcessingFailed', failedEventData);
      throw error;
    }
  }

  disconnectRemoteAudio(): void {
    console.log('[AudioManager] disconnectRemoteAudio called');
    
    if (this.remoteAudioElement) {
      this.remoteAudioElement.pause();
      this.remoteAudioElement.srcObject = null;
      this.remoteAudioElement.load();
      console.log('[AudioManager] Remote audio disconnected and reset');
    }
  }

  setInputVolume(volume: number): void {
    const clampedVolume = Math.max(0, Math.min(1, volume));
    this.inputVolume = clampedVolume;
    console.log('[AudioManager] Input volume set to:', clampedVolume);
  }

  setOutputVolume(volume: number): void {
    const clampedVolume = Math.max(0, Math.min(1, volume));
    this.outputVolume = clampedVolume;
    
    if (this.remoteAudioElement) {
      this.remoteAudioElement.volume = clampedVolume;
    }
    
    console.log('[AudioManager] Output volume set to:', clampedVolume);
  }

  getInputVolume(): number {
    return this.inputVolume;
  }

  getOutputVolume(): number {
    return this.outputVolume;
  }

  setAudioDeviceId(deviceId: string): void {
    this.audioDeviceId = deviceId;
    console.log('[AudioManager] Audio device ID set to:', deviceId);
  }

  getAudioDeviceId(): string | null {
    return this.audioDeviceId;
  }

  getRemoteAudioElement(): HTMLAudioElement | null {
    return this.remoteAudioElement;
  }

  isAudioInitialized(): boolean {
    return this.isInitialized;
  }

  dispose(): void {
    console.log('[AudioManager] dispose called');
    
    this.disconnectRemoteAudio();

    if (this.silentAudioElement) {
      console.log('[AudioManager] Cleaning up silent audio element');
      this.silentAudioElement.pause();
      this.silentAudioElement.src = '';
      if (this.silentAudioElement.parentNode) {
        this.silentAudioElement.parentNode.removeChild(this.silentAudioElement);
      }
      this.silentAudioElement = null;
    }

    if (this.remoteAudioElement && !this.isCustomRemoteAudioElement) {
      console.log('[AudioManager] Cleaning up remote audio element');
      if (this.remoteAudioElement.parentNode) {
        this.remoteAudioElement.parentNode.removeChild(this.remoteAudioElement);
      }
      this.remoteAudioElement = null;
    } else if (this.isCustomRemoteAudioElement) {
      console.log('[AudioManager] Keeping custom remote audio element');
      if (this.remoteAudioElement) {
        this.remoteAudioElement.srcObject = null;
      }
    }

    this.isInitialized = false;
    this.isCustomRemoteAudioElement = false;
    this.audioDeviceId = null;
    console.log('[AudioManager] dispose complete');
  }
}
