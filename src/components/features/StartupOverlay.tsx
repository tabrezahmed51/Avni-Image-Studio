import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface StartupOverlayProps {
  onClose: () => void;
}

interface PixelStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}

const PALETTE = ['#facc15', '#a855f7', '#ec4899', '#38bdf8', '#fef08a'];

export default function StartupOverlay({ onClose }: StartupOverlayProps) {
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingPhase, setLoadingPhase] = useState('Connecting to Supabase...');
  const [isLoaded, setIsLoaded] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });

  // 1. Progress bar simulation
  useEffect(() => {
    let rafId = 0;
    const startProgress = () => {
      const startTime = Date.now();
      const duration = 2400;

      const update = () => {
        const elapsed = Date.now() - startTime;
        const ratio = Math.min(elapsed / duration, 1);

        const progress = Math.round(ratio * 100);
        setLoadingProgress(progress);

        if (progress < 25) {
          setLoadingPhase('Connecting to Supabase...');
        } else if (progress < 55) {
          setLoadingPhase('Initializing AI Engine...');
        } else if (progress < 85) {
          setLoadingPhase('Loading Multi-Provider Modalities...');
        } else if (progress < 100) {
          setLoadingPhase('Synchronizing Studio Workspace...');
        } else {
          setLoadingPhase('Ready to Create!');
          setIsLoaded(true);
          return;
        }

        if (ratio < 1) {
          rafId = requestAnimationFrame(update);
        }
      };

      rafId = requestAnimationFrame(update);
    };

    const timer = setTimeout(startProgress, 200);
    return () => {
      clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // 2. Responsive Canvas pixel/nebula animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let stars: PixelStar[] = [];

    const initStars = (w: number, h: number) => {
      const count = Math.min(180, Math.max(60, Math.floor((w * h) / 9500)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.15 - Math.random() * 0.35,
        size: Math.random() < 0.7 ? 2 : 3,
        alpha: 0.25 + Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      }));
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initStars(width, height);
    };

    resize();
    window.addEventListener('resize', resize);

    let tick = 0;
    const render = () => {
      tick += 0.02;
      ctx.fillStyle = '#07070c';
      ctx.fillRect(0, 0, width, height);

      // Responsive radial nebula glow following pointer subtly
      const cx = width * (0.5 + (pointerRef.current.x - 0.5) * 0.08);
      const cy = height * (0.46 + (pointerRef.current.y - 0.5) * 0.08);
      const radius = Math.max(width, height) * 0.55;

      const violetGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      violetGrad.addColorStop(0, 'rgba(168, 85, 247, 0.24)');
      violetGrad.addColorStop(0.4, 'rgba(234, 179, 8, 0.09)');
      violetGrad.addColorStop(1, 'rgba(7, 7, 12, 0)');
      ctx.fillStyle = violetGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle responsive pixel grid
      const gridStep = width < 640 ? 32 : 44;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      for (let gx = 0; gx < width; gx += gridStep) {
        for (let gy = 0; gy < height; gy += gridStep) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Crisp pixel particles
      for (const s of stars) {
        s.x += s.vx;
        s.y += s.vy;
        if (s.y < -8) {
          s.y = height + 8;
          s.x = Math.random() * width;
        }
        if (s.x < -8) s.x = width + 8;
        if (s.x > width + 8) s.x = -8;

        const twinkle = 0.45 + 0.55 * Math.sin(tick * 2 + s.phase);
        ctx.globalAlpha = s.alpha * twinkle;
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleEnter = () => {
    sessionStorage.setItem('hasSeenStartupVideo', 'true');
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.6, ease: 'easeInOut' } }}
      onPointerMove={(e) => {
        pointerRef.current = {
          x: e.clientX / Math.max(1, window.innerWidth),
          y: e.clientY / Math.max(1, window.innerHeight),
        };
      }}
      className="fixed inset-0 z-[9999] bg-[#07070c] overflow-hidden select-none flex flex-col items-center justify-center"
    >
      {/* Responsive Canvas Pixel Field */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Top Header */}
      <div className="absolute top-4 sm:top-6 left-4 sm:left-6 right-4 sm:right-6 z-10 flex justify-between items-center">
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex items-center gap-2.5 bg-black/50 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-white/10"
        >
          <div className="w-5 h-5 studio-gradient rounded-md flex items-center justify-center shadow-lg shadow-violet-500/20">
            <Sparkles className="w-3 h-3 text-white animate-pulse" />
          </div>
          <span className="font-display font-extrabold text-xs sm:text-sm tracking-wider text-white">AVNI</span>
        </motion.div>

        <button
          type="button"
          onClick={handleEnter}
          className="text-[11px] text-white/70 hover:text-white bg-black/40 hover:bg-black/60 border border-white/10 rounded-full px-3 py-1 transition-all"
        >
          Skip →
        </button>
      </div>

      {/* Center Responsive SVG Vector Emblem */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="relative z-10 flex flex-col items-center px-6 text-center pb-14"
      >
        <motion.svg
          viewBox="0 0 160 160"
          className="w-28 h-28 sm:w-36 sm:h-36 md:w-44 md:h-44 drop-shadow-[0_0_32px_rgba(234,179,8,0.45)]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          animate={{ rotate: [0, 360] }}
          transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
        >
          <defs>
            <linearGradient id="startup-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fef08a" />
              <stop offset="70%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <radialGradient id="startup-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f472b6" stopOpacity="0.85" />
              <stop offset="55%" stopColor="#a855f7" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#07070c" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="80" cy="80" r="72" stroke="url(#startup-gold)" strokeWidth="1.2" strokeDasharray="6 6" opacity="0.55" />
          <circle cx="80" cy="80" r="56" stroke="url(#startup-gold)" strokeWidth="1.8" opacity="0.8" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path
              key={deg}
              d="M80 24 C94 24, 110 35, 116 52 C119 62, 112 74, 100 77 C88 80, 74 70, 70 58 C67 46, 76 34, 88 30"
              stroke="url(#startup-gold)"
              strokeWidth="3"
              strokeLinecap="round"
              transform={`rotate(${deg} 80 80)`}
              opacity="0.92"
            />
          ))}
          <circle cx="80" cy="80" r="24" fill="url(#startup-core)" />
          <path d="M80 54 L60 102 H71 L80 78 L89 102 H100 L80 54 Z" fill="url(#startup-gold)" />
          <path d="M70 88 H90" stroke="url(#startup-gold)" strokeWidth="3" strokeLinecap="round" />
          <circle cx="80" cy="78" r="4.5" fill="#ffffff" />
        </motion.svg>

        <h1 className="mt-4 font-display text-3xl sm:text-5xl md:text-6xl font-black tracking-[0.28em] text-transparent bg-clip-text bg-gradient-to-b from-white via-[#fef08a] to-[#ca8a04]">
          AVNI
        </h1>
        <p className="mt-1.5 text-[10px] sm:text-xs font-bold tracking-[0.35em] uppercase text-[#ffe27d]/90">
          IMAGE STUDIO
        </p>
        <p className="mt-3 text-xs sm:text-sm text-zinc-400 italic font-display">
          "Imagination is next reality"
        </p>
      </motion.div>

      {/* Bottom Responsive Status Bar */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="absolute bottom-0 left-0 right-0 w-full z-10 backdrop-blur-md bg-black/85 border-t border-white/10 py-3 px-4 sm:px-6 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 select-none"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="w-4 h-4 text-primary animate-pulse shrink-0" />
          <span className="font-display text-xs sm:text-sm font-bold text-white tracking-tight shrink-0">
            Avni Image Studio
          </span>
          <span className="text-white/20 hidden md:inline">|</span>
          <div className="text-[10px] text-white/70 truncate hidden sm:block">
            {!isLoaded ? (
              <span className="animate-pulse">{loadingPhase}</span>
            ) : (
              <span className="text-emerald-400 font-medium">Ready to Create</span>
            )}
          </div>
        </div>

        {!isLoaded && (
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[9px] text-white/50 font-mono tracking-wider hidden sm:inline">LOADING</span>
            <div className="w-20 sm:w-32 h-1 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-primary"
                style={{ width: `${loadingProgress}%` }}
              />
            </div>
            <span className="text-[10px] text-white/50 font-mono w-8 text-right">{loadingProgress}%</span>
          </div>
        )}

        <div className="flex items-center gap-3 shrink-0 ml-auto sm:ml-0">
          <AnimatePresence mode="wait">
            {!isLoaded ? (
              <motion.button
                key="skip"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.8 }}
                exit={{ opacity: 0 }}
                whileHover={{ opacity: 1 }}
                onClick={handleEnter}
                className="text-[10px] text-white/75 hover:text-white transition-colors uppercase tracking-widest font-semibold cursor-pointer py-1 px-2.5"
              >
                Skip
              </motion.button>
            ) : (
              <motion.div
                key="enter-btn"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 200, damping: 15 }}
              >
                <Button
                  onClick={handleEnter}
                  className="studio-gradient text-white border-0 text-xs px-4 h-8 rounded-lg hover:scale-105 active:scale-95 transition-all shadow-md shadow-violet-500/10 flex items-center gap-1"
                >
                  Enter Studio
                  <ArrowRight className="w-3 h-3 ml-0.5" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}
