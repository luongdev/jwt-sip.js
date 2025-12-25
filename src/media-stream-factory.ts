import { AudioManager } from './audio-manager';

export function createMediaStreamFactory(audioManager: AudioManager) {
  return async (constraints: MediaStreamConstraints): Promise<MediaStream> => {
    console.log('Custom MediaStreamFactory called with constraints:', constraints);
    
    if (!constraints.audio && !constraints.video) {
      return Promise.resolve(new MediaStream());
    }
    
    return await audioManager.getInputStreamForCall();
  };
}
