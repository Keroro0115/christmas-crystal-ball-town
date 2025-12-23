
import React, { useEffect, useRef, useState } from 'react';
import { ThreeManager } from './services/ThreeManager';
import { HandTrackingService, HandData, GestureType } from './services/HandTrackingService';
import { EngineStatus, PerformanceStats } from './types';
import PerformanceMonitor from './components/PerformanceMonitor';
import FallbackUI from './components/FallbackUI';
import { Info, Sparkles, Camera, CameraOff, Hand, Maximize, RotateCcw, Target, Zap, MousePointer2, Keyboard } from 'lucide-react';

const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const managerRef = useRef<ThreeManager | null>(null);
  const handTrackerRef = useRef<HandTrackingService | null>(null);
  
  const [status, setStatus] = useState<EngineStatus>(EngineStatus.INITIALIZING);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [currentGesture, setCurrentGesture] = useState<GestureType>(GestureType.NONE);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showNoteToast, setShowNoteToast] = useState(false);
  const [stats, setStats] = useState<PerformanceStats>({
    fps: 0,
    memory: 0,
    drawCalls: 0,
    triangles: 0
  });

  useEffect(() => {
    if (!containerRef.current) return;

    const manager = new ThreeManager(
      containerRef.current,
      (newStatus, err) => {
        setStatus(newStatus);
        if (err) setErrorMsg(err);
      },
      (newStats) => setStats(newStats),
      () => {
        setShowNoteToast(true);
        setTimeout(() => setShowNoteToast(false), 2500);
      }
    );
    
    managerRef.current = manager;
    manager.animate();

    const resizeHandler = () => manager.handleResize();
    
    const mouseMoveHandler = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -(e.clientY / window.innerHeight) * 2 + 1;
      manager.updateMousePointer(x, y);
    };

    const mouseClickHandler = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -(e.clientY / window.innerHeight) * 2 + 1;
      manager.updateMousePointer(x, y, true);
    };

    const wheelHandler = (e: WheelEvent) => {
      manager.updateScroll(e.deltaY);
    };

    const keyHandler = (e: KeyboardEvent) => {
      manager.updateKeyboard(e.key);
    };

    window.addEventListener('resize', resizeHandler);
    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mousedown', mouseClickHandler);
    window.addEventListener('wheel', wheelHandler);
    window.addEventListener('keydown', keyHandler);

    return () => {
      window.removeEventListener('resize', resizeHandler);
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mousedown', mouseClickHandler);
      window.removeEventListener('wheel', wheelHandler);
      window.removeEventListener('keydown', keyHandler);
      manager.dispose();
    };
  }, []);

  const toggleCamera = async () => {
    if (isCameraActive) {
      handTrackerRef.current?.stop();
      setIsCameraActive(false);
      setCurrentGesture(GestureType.NONE);
      managerRef.current?.updateHandInteractions(null);
    } else {
      if (!videoRef.current) return;
      if (!handTrackerRef.current) {
        handTrackerRef.current = new HandTrackingService(videoRef.current, (data) => {
          setCurrentGesture(data?.gesture || GestureType.NONE);
          managerRef.current?.updateHandInteractions(data);
        });
      }
      await handTrackerRef.current.start();
      setIsCameraActive(true);
    }
  };

  return (
    <div className="relative w-full h-full bg-[#020617] overflow-hidden select-none font-sans cursor-crosshair">
      <div ref={containerRef} className="w-full h-full" />

      {/* Camera Preview */}
      <div className={`absolute bottom-4 left-4 w-48 h-36 bg-slate-900 rounded-xl overflow-hidden border border-white/10 shadow-2xl transition-transform duration-500 ${isCameraActive ? 'translate-y-0 opacity-100' : 'translate-y-12 opacity-0 pointer-events-none'}`}>
        <video ref={videoRef} className="w-full h-full object-cover scale-x-[-1]" autoPlay playsInline muted />
      </div>

      {status === EngineStatus.RUNNING && (
        <>
          <PerformanceMonitor stats={stats} />
          
          <div className="absolute top-4 right-4 flex items-center gap-3">
            <button 
              onClick={toggleCamera}
              className={`flex items-center gap-2 px-4 py-2 rounded-full border transition-all ${isCameraActive ? 'bg-blue-600/20 border-blue-500 text-blue-400' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'}`}
            >
              {isCameraActive ? <Camera size={16} /> : <CameraOff size={16} />}
              <span className="text-xs font-semibold uppercase tracking-tighter">Hand Sense</span>
            </button>
            <div className="bg-black/40 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 flex items-center gap-2">
              <Sparkles size={16} className="text-yellow-400" />
              <span className="text-white text-xs font-black uppercase tracking-widest">Multi-Touch Globe</span>
            </div>
          </div>

          {showNoteToast && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-yellow-400 text-black px-8 py-3 rounded-full font-black flex items-center gap-3 shadow-[0_0_40px_rgba(250,204,21,0.5)] animate-bounce z-[100] border-2 border-black">
              <span>MAGIC REVEAL!</span>
            </div>
          )}

          {/* Interaction Guide */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-4 pointer-events-none">
            <div className="bg-black/70 backdrop-blur-2xl px-10 py-5 rounded-3xl border border-white/10 flex items-center gap-10 text-white/80 shadow-3xl">
              <div className="flex flex-col items-center gap-1.5 text-[11px] font-black uppercase tracking-tighter">
                <MousePointer2 size={18} className="text-yellow-400" />
                <span>Click to Light</span>
              </div>
              <div className="w-px h-10 bg-white/10" />
              <div className="flex flex-col items-center gap-1.5 text-[11px] font-black uppercase tracking-tighter">
                <Keyboard size={18} className="text-orange-400" />
                <span>WASD to Spin</span>
              </div>
              <div className="w-px h-10 bg-white/10" />
              <div className="flex flex-col items-center gap-1.5 text-[11px] font-black uppercase tracking-tighter">
                <Hand size={18} className="text-blue-400" />
                <span>Pinch to Zoom</span>
              </div>
            </div>
          </div>
        </>
      )}

      {status === EngineStatus.INITIALIZING && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#020617] z-50">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-white text-xs font-black tracking-widest uppercase animate-pulse">Summoning Village...</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
