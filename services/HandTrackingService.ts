
import { EngineStatus } from '../types';

export enum GestureType {
  NONE = 'NONE',
  OPEN_PALM = 'OPEN_PALM',
  PINCH = 'PINCH',
  POINTING = 'POINTING',
  FIST = 'FIST'
}

export interface HandData {
  landmarks: any[];
  gesture: GestureType;
  ndc: { x: number, y: number }; // Normalized Device Coordinates for Three.js
  confidence: number;
}

export class HandTrackingService {
  private hands: any;
  private camera: any;
  private videoElement: HTMLVideoElement;
  private onData: (data: HandData | null) => void;
  private lastGesture: GestureType = GestureType.NONE;

  constructor(videoElement: HTMLVideoElement, onData: (data: HandData | null) => void) {
    this.videoElement = videoElement;
    this.onData = onData;

    // Access MediaPipe via globals from index.html
    const Hands = (window as any).Hands;
    const Camera = (window as any).Camera;

    if (!Hands || !Camera) {
      console.error('MediaPipe not loaded');
      return;
    }

    this.hands = new Hands({
      locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });

    this.hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.7,
    });

    this.hands.onResults(this.processResults.bind(this));

    this.camera = new Camera(this.videoElement, {
      onFrame: async () => {
        await this.hands.send({ image: this.videoElement });
      },
      width: 640,
      height: 480,
    });
  }

  public async start() {
    try {
      await this.camera.start();
    } catch (err) {
      console.error('Camera start failed', err);
    }
  }

  public stop() {
    this.camera?.stop();
  }

  private processResults(results: any) {
    if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
      this.onData(null);
      return;
    }

    const landmarks = results.multiHandLandmarks[0];
    const gesture = this.detectGesture(landmarks);
    
    // Map camera [0,1] to Three.js NDC [-1,1]
    // Note: Camera is usually mirrored, so we invert X
    const indexTip = landmarks[8];
    const ndc = {
      x: (1 - indexTip.x) * 2 - 1,
      y: -(indexTip.y * 2 - 1)
    };

    this.onData({
      landmarks,
      gesture,
      ndc,
      confidence: results.multiHandedness[0].score
    });
  }

  private detectGesture(lm: any[]): GestureType {
    // Basic finger positions
    const thumbTip = lm[4];
    const indexTip = lm[8];
    const middleTip = lm[12];
    const ringTip = lm[16];
    const pinkyTip = lm[20];

    const indexBase = lm[5];
    const middleBase = lm[9];
    const ringBase = lm[13];
    const pinkyBase = lm[17];

    // Distance calculation
    const dist = (p1: any, p2: any) => Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);

    // 1. Pinch: Thumb tip near Index tip
    if (dist(thumbTip, indexTip) < 0.05) return GestureType.PINCH;

    // 2. Fist: All tips below bases
    const isFist = indexTip.y > indexBase.y && middleTip.y > middleBase.y && ringTip.y > ringBase.y && pinkyTip.y > pinkyBase.y;
    if (isFist) return GestureType.FIST;

    // 3. Pointing: Only index finger up
    const isPointing = indexTip.y < indexBase.y && middleTip.y > middleBase.y && ringTip.y > ringBase.y;
    if (isPointing) return GestureType.POINTING;

    // 4. Open Palm: All tips significantly above bases
    const isOpen = indexTip.y < indexBase.y && middleTip.y < middleBase.y && ringTip.y < ringBase.y && pinkyTip.y < pinkyBase.y;
    if (isOpen) return GestureType.OPEN_PALM;

    return GestureType.NONE;
  }
}
