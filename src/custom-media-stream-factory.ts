import { AudioManager } from './audio-manager';

export function createCustomMediaStreamFactory(audioManager: AudioManager) {
  return (constraints: MediaStreamConstraints): Promise<MediaStream> => {
    console.log('Custom MediaStreamFactory called with constraints:', constraints);
    
    if (!constraints.audio && !constraints.video) {
      return Promise.resolve(new MediaStream());
    }
    
    const inputStream = audioManager.getInputStream();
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
}
