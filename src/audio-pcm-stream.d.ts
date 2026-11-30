declare module '@fugood/react-native-audio-pcm-stream' {
  type Options = {
    sampleRate: number;
    channels: number;
    bitsPerSample: number;
    audioSource?: number;
    bufferSize?: number;
    wavFile: string;
  };
  const LiveAudioStream: {
    init: (options: Options) => Promise<void>;
    start: () => void;
    stop: () => void;
    on: (event: 'data', callback: (data: string) => void) => void;
  };
  export default LiveAudioStream;
}
