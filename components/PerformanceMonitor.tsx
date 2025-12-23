
import React from 'react';
import { PerformanceStats } from '../types';
import { Activity, Database, Layers, Monitor } from 'lucide-react';

interface Props {
  stats: PerformanceStats;
}

const PerformanceMonitor: React.FC<Props> = ({ stats }) => {
  return (
    <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-md border border-white/10 p-4 rounded-xl text-white text-xs space-y-3 shadow-2xl pointer-events-none">
      <div className="flex items-center gap-2">
        <Activity size={14} className={stats.fps > 55 ? 'text-green-400' : 'text-yellow-400'} />
        <span className="font-mono">FPS: {stats.fps}</span>
      </div>
      <div className="flex items-center gap-2">
        <Database size={14} className="text-blue-400" />
        <span className="font-mono">Memory: {stats.memory} MB</span>
      </div>
      <div className="flex items-center gap-2">
        <Layers size={14} className="text-purple-400" />
        <span className="font-mono">Draw Calls: {stats.drawCalls}</span>
      </div>
      <div className="flex items-center gap-2">
        <Monitor size={14} className="text-cyan-400" />
        <span className="font-mono">Triangles: {(stats.triangles / 1000).toFixed(1)}k</span>
      </div>
    </div>
  );
};

export default PerformanceMonitor;
