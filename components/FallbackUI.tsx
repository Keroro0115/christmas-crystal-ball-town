
import React from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

interface Props {
  message: string;
  isRecoverable?: boolean;
}

const FallbackUI: React.FC<Props> = ({ message, isRecoverable = true }) => {
  return (
    <div className="flex flex-col items-center justify-center h-full w-full bg-slate-950 text-white p-6 text-center">
      <div className="bg-red-500/10 border border-red-500/50 p-8 rounded-2xl max-w-md space-y-4">
        <AlertTriangle size={48} className="text-red-500 mx-auto" />
        <h2 className="text-2xl font-bold tracking-tight">System Notice</h2>
        <p className="text-slate-400 leading-relaxed">
          {message || 'An unexpected graphics error occurred.'}
        </p>
        
        {isRecoverable ? (
          <button 
            onClick={() => window.location.reload()}
            className="flex items-center gap-2 px-6 py-3 bg-white text-slate-950 font-semibold rounded-full hover:bg-slate-200 transition-colors mx-auto"
          >
            <RefreshCcw size={18} />
            Try Again
          </button>
        ) : (
          <div className="p-4 bg-slate-900 rounded-lg text-sm text-slate-500 italic">
            Please try opening this app in a WebGL-compatible browser.
          </div>
        )}
      </div>

      {/* Canvas 2D Downgrade visualization placeholder */}
      <div className="mt-12 text-slate-600 text-xs max-w-sm">
        <p>If WebGL is unavailable, a 2D lightweight experience would usually load here as a backup.</p>
        <div className="mt-4 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-slate-700 w-2/3 animate-pulse"></div>
        </div>
      </div>
    </div>
  );
};

export default FallbackUI;
