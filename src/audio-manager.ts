import { EventEmitter } from './event-emitter';
import type { AudioInputFailedEventData, AudioContextFailedEventData, AudioProcessingFailedEventData } from './types';

export class AudioManager extends EventEmitter {
  private audioContext: AudioContext | null = null;
  private inputStream: MediaStream | null = null;
  private silentSource: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private inputGainNode: GainNode | null = null;
  private outputGainNode: GainNode | null = null;
  private remoteAudioElement: HTMLAudioElement | null = null;
  private remoteMediaSource: MediaElementAudioSourceNode | null = null;
  private isInitialized = false;
  private eventListeners: Array<{ element: EventTarget; event: string; handler: EventListener }> = [];

  async initialize(customInputStream?: MediaStream, customAudioContext?: AudioContext): Promise<void> {
    try {
      await this.initializeAudioContext(customAudioContext);
      await this.initializeInputStream(customInputStream);
      this.setupAudioNodes();
      this.startSilentAudio();
      this.isInitialized = true;
    } catch (error) {
      throw new Error(`Failed to initialize AudioManager: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async initializeAudioContext(customAudioContext?: AudioContext): Promise<void> {
    try {
      if (customAudioContext) {
        this.audioContext = customAudioContext;
      } else {
        this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      if (this.audioContext.state !== 'running' && this.audioContext.state !== 'suspended') {
        throw new Error(`AudioContext in invalid state: ${this.audioContext.state}`);
      }
    } catch (error) {
      const failedEventData: AudioContextFailedEventData = {
        error: error instanceof Error ? error.message : 'Unknown AudioContext error',
        timestamp: Date.now()
      };
      this.emit('audioContextFailed', failedEventData);
      throw error;
    }
  }

  private async initializeInputStream(customInputStream?: MediaStream): Promise<void> {
    try {
      if (customInputStream) {
        this.validateInputStream(customInputStream);
        this.inputStream = customInputStream;
      } else {
        this.inputStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      }
    } catch (error) {
      const failedEventData: AudioInputFailedEventData = {
        error: error instanceof Error ? error.message : 'Unknown audio input error',
        timestamp: Date.now()
      };
      this.emit('audioInputFailed', failedEventData);
      throw error;
    }
  }

  private validateInputStream(stream: MediaStream): void {
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      throw new Error('MediaStream must contain at least one audio track');
    }
  }

  private setupAudioNodes(): void {
    if (!this.audioContext) {
      throw new Error('AudioContext not initialized');
    }

    try {
      this.inputGainNode = this.audioContext.createGain();
      this.outputGainNode = this.audioContext.createGain();
      
      this.inputGainNode.gain.setValueAtTime(1.0, this.audioContext.currentTime);
      this.outputGainNode.gain.setValueAtTime(1.0, this.audioContext.currentTime);
      
      this.outputGainNode.connect(this.audioContext.destination);
    } catch (error) {
      const failedEventData: AudioProcessingFailedEventData = {
        error: error instanceof Error ? error.message : 'Unknown audio processing error',
        timestamp: Date.now()
      };
      this.emit('audioProcessingFailed', failedEventData);
      throw error;
    }
  }

  async connectRemoteAudio(remoteStream: MediaStream): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('AudioManager not properly initialized');
    }

    console.log('[AudioManager] connectRemoteAudio called, stream tracks:', remoteStream.getTracks().length);

    this.disconnectRemoteAudio();

    try {
      this.remoteAudioElement = document.createElement('audio');
      this.remoteAudioElement.srcObject = remoteStream;
      this.remoteAudioElement.autoplay = true;
      this.remoteAudioElement.muted = false;
      this.remoteAudioElement.volume = this.getOutputVolume();
      
      document.body.appendChild(this.remoteAudioElement);
      
      console.log('[AudioManager] Audio element created and appended, attempting play...');
      
      try {
        await this.remoteAudioElement.play();
        console.log('[AudioManager] Audio element playing successfully');
      } catch (playError) {
        console.error('[AudioManager] Play failed, retrying with user interaction:', playError);
        
        const retryPlay = async () => {
          if (this.remoteAudioElement) {
            try {
              await this.remoteAudioElement.play();
              console.log('[AudioManager] Audio element playing after retry');
              document.removeEventListener('click', retryPlay);
              document.removeEventListener('touchstart', retryPlay);
            } catch (retryError) {
              console.error('[AudioManager] Retry play failed:', retryError);
            }
          }
        };
        
        document.addEventListener('click', retryPlay, { once: true });
        document.addEventListener('touchstart', retryPlay, { once: true });
        
        throw playError;
      }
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
      console.log('[AudioManager] Cleaning up audio element');
      this.remoteAudioElement.pause();
      this.remoteAudioElement.srcObject = null;
      if (this.remoteAudioElement.parentNode) {
        this.remoteAudioElement.parentNode.removeChild(this.remoteAudioElement);
      }
      this.remoteAudioElement = null;
    }
    
    if (this.remoteMediaSource) {
      console.log('[AudioManager] Disconnecting media source');
      this.remoteMediaSource.disconnect();
      this.remoteMediaSource = null;
    }
    
    console.log('[AudioManager] Remote audio disconnected');
  }

  setInputVolume(volume: number): void {
    if (!this.inputGainNode) {
      throw new Error('Input gain node not initialized');
    }

    const clampedVolume = Math.max(0, Math.min(1, volume));
    this.inputGainNode.gain.setValueAtTime(clampedVolume, this.audioContext!.currentTime);
  }

  setOutputVolume(volume: number): void {
    const clampedVolume = Math.max(0, Math.min(1, volume));
    
    if (this.outputGainNode && this.audioContext) {
      this.outputGainNode.gain.setValueAtTime(clampedVolume, this.audioContext.currentTime);
    }
    
    if (this.remoteAudioElement) {
      this.remoteAudioElement.volume = clampedVolume;
    }
  }

  getInputVolume(): number {
    return this.inputGainNode ? this.inputGainNode.gain.value : 1.0;
  }

  getOutputVolume(): number {
    return this.outputGainNode ? this.outputGainNode.gain.value : 1.0;
  }

  private startSilentAudio(): void {
    if (!this.audioContext) {
      throw new Error('AudioContext not initialized');
    }

    try {
      this.silentSource = this.audioContext.createOscillator();
      this.gainNode = this.audioContext.createGain();
      
      this.silentSource.frequency.setValueAtTime(20, this.audioContext.currentTime);
      this.gainNode.gain.setValueAtTime(0.001, this.audioContext.currentTime);
      
      this.silentSource.connect(this.gainNode);
      this.gainNode.connect(this.audioContext.destination);
      
      this.silentSource.start();

      const stateChangeHandler = () => {
        if (this.audioContext && this.audioContext.state === 'suspended') {
          this.audioContext.resume().catch(error => {
            console.warn('Failed to resume AudioContext:', error);
          });
        }
      };

      const visibilityChangeHandler = () => {
        if (!document.hidden && this.audioContext && this.audioContext.state === 'suspended') {
          this.audioContext.resume().catch(error => {
            console.warn('Failed to resume AudioContext on visibility change:', error);
          });
        }
      };

      const userInteractionHandler = () => {
        if (this.audioContext && this.audioContext.state === 'suspended') {
          this.audioContext.resume().catch(error => {
            console.warn('Failed to resume AudioContext on user interaction:', error);
          });
        }
      };

      this.audioContext.addEventListener('statechange', stateChangeHandler);
      this.eventListeners.push({ element: this.audioContext, event: 'statechange', handler: stateChangeHandler });

      document.addEventListener('visibilitychange', visibilityChangeHandler);
      this.eventListeners.push({ element: document, event: 'visibilitychange', handler: visibilityChangeHandler });

      ['click', 'keydown', 'touchstart'].forEach(eventType => {
        document.addEventListener(eventType, userInteractionHandler, { passive: true });
        this.eventListeners.push({ element: document, event: eventType, handler: userInteractionHandler });
      });

    } catch (error) {
      console.warn('Failed to start silent audio:', error);
    }
  }

  async updateInputStream(newStream: MediaStream): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('AudioManager not initialized');
    }

    try {
      this.validateInputStream(newStream);
      
      if (this.inputStream) {
        this.inputStream.getTracks().forEach(track => track.stop());
      }
      
      this.inputStream = newStream;
    } catch (error) {
      throw new Error(`Failed to update input stream: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  getInputStream(): MediaStream | null {
    return this.inputStream;
  }

  getAudioContext(): AudioContext | null {
    return this.audioContext;
  }

  isAudioInitialized(): boolean {
    return this.isInitialized;
  }

  hasValidInputStream(): boolean {
    return this.inputStream !== null && this.inputStream.getTracks().length > 0;
  }

  getInputStreamTracks(): MediaStreamTrack[] {
    return this.inputStream ? this.inputStream.getTracks() : [];
  }

  dispose(): void {
    this.disconnectRemoteAudio();

    this.eventListeners.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler);
    });
    this.eventListeners = [];

    if (this.silentSource) {
      try {
        this.silentSource.stop();
        this.silentSource.disconnect();
      } catch (error) {
        console.warn('Error stopping silent source:', error);
      }
      this.silentSource = null;
    }

    if (this.gainNode) {
      this.gainNode.disconnect();
      this.gainNode = null;
    }

    if (this.inputGainNode) {
      this.inputGainNode.disconnect();
      this.inputGainNode = null;
    }

    if (this.outputGainNode) {
      this.outputGainNode.disconnect();
      this.outputGainNode = null;
    }

    if (this.inputStream) {
      this.inputStream.getTracks().forEach(track => track.stop());
      this.inputStream = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(error => {
        console.warn('Error closing AudioContext:', error);
      });
      this.audioContext = null;
    }

    this.isInitialized = false;
  }
}