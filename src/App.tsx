/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, RotateCcw, Trophy, Settings, Info, Volume2, VolumeX } from 'lucide-react';
import confetti from 'canvas-confetti';

// --- Constants ---
const BUBBLE_RADIUS = 18;
const ROWS = 12;
const COLS = 10;
const CANVAS_WIDTH = COLS * BUBBLE_RADIUS * 2 + BUBBLE_RADIUS;
const CANVAS_HEIGHT = 500;
const COLORS = ['#FF4D4D', '#4DFF4D', '#4D4DFF', '#FFFF4D', '#FF4DFF', '#4DFFFF'];
const SHOOTER_Y = CANVAS_HEIGHT - 40;
const SHOOTER_X = CANVAS_WIDTH / 2;
const MAX_SHOTS_BEFORE_ADVANCE = 6;
const INITIAL_BUBBLES = 50;

type Bubble = {
  x: number;
  y: number;
  color: string;
  active: boolean;
  row: number;
  col: number;
};

type Projectile = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'start' | 'playing' | 'gameover' | 'phasecomplete'>('start');
  const [score, setScore] = useState(0);
  const [floatingScores, setFloatingScores] = useState<{ id: number, x: number, y: number, points: number }[]>([]);
  const [level, setLevel] = useState(1);
  const [grid, setGrid] = useState<(Bubble | null)[][]>([]);
  const [currentProjectile, setCurrentProjectile] = useState<Projectile | null>(null);
  const [currentColor, setCurrentColor] = useState(COLORS[Math.floor(Math.random() * COLORS.length)]);
  const [nextColor, setNextColor] = useState(COLORS[Math.floor(Math.random() * COLORS.length)]);
  const [mousePos, setMousePos] = useState({ x: SHOOTER_X, y: 0 });
  const [isMuted, setIsMuted] = useState(false);
  const [bubblesLeft, setBubblesLeft] = useState(INITIAL_BUBBLES);
  const [shotsFired, setShotsFired] = useState(0);

  const shotsLimit = Math.max(3, 8 - level);

  // Initialize Grid
  const initGrid = useCallback((lvl: number) => {
    const newGrid: (Bubble | null)[][] = [];
    const initialRows = Math.min(ROWS - 3, 3 + lvl);
    for (let r = 0; r < ROWS; r++) {
      newGrid[r] = [];
      for (let c = 0; c < COLS; c++) {
        if (r < initialRows) {
          const { x, y } = getBubbleCoords(r, c);
          newGrid[r][c] = {
            x,
            y,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
            active: true,
            row: r,
            col: c,
          };
        } else {
          newGrid[r][c] = null;
        }
      }
    }
    setGrid(newGrid);
    setBubblesLeft(INITIAL_BUBBLES + (lvl * 5));
    setShotsFired(0);
    setCurrentColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
    setNextColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
  }, []);

  function getBubbleCoords(row: number, col: number) {
    const x = col * BUBBLE_RADIUS * 2 + BUBBLE_RADIUS + (row % 2 === 1 ? BUBBLE_RADIUS : 0);
    const y = row * BUBBLE_RADIUS * Math.sqrt(3) + BUBBLE_RADIUS;
    return { x, y };
  }

  const startGame = () => {
    setScore(0);
    setLevel(1);
    initGrid(1);
    setGameState('playing');
  };

  const startNextPhase = () => {
    const nextLvl = level + 1;
    setLevel(nextLvl);
    initGrid(nextLvl);
    setGameState('playing');
  };

  const checkWin = (currentGrid: (Bubble | null)[][]) => {
    const isEmpty = currentGrid.every(row => row.every(b => b === null));
    if (isEmpty) {
      setGameState('phasecomplete');
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  };

  const shoot = () => {
    if (gameState !== 'playing' || currentProjectile || bubblesLeft <= 0) return;

    const angle = Math.atan2(mousePos.y - SHOOTER_Y, mousePos.x - SHOOTER_X);
    const speed = 12;
    setCurrentProjectile({
      x: SHOOTER_X,
      y: SHOOTER_Y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: currentColor,
    });
    setCurrentColor(nextColor);
    setNextColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
    setBubblesLeft(prev => prev - 1);
    setShotsFired(prev => prev + 1);
  };

  const swapBubbles = () => {
    if (gameState !== 'playing' || currentProjectile) return;
    const temp = currentColor;
    setCurrentColor(nextColor);
    setNextColor(temp);
  };

  const advanceGrid = useCallback(() => {
    setGrid(prevGrid => {
      const newGrid: (Bubble | null)[][] = [];
      // Check if bottom row has bubbles
      const lastRow = prevGrid[ROWS - 1];
      if (lastRow.some(b => b !== null)) {
        setGameState('gameover');
        return prevGrid;
      }

      // Shift existing rows down
      for (let r = ROWS - 1; r > 0; r--) {
        newGrid[r] = prevGrid[r - 1].map(b => {
          if (!b) return null;
          const coords = getBubbleCoords(r, b.col);
          return { ...b, x: coords.x, y: coords.y, row: r };
        });
      }

      // Add new top row
      newGrid[0] = [];
      for (let c = 0; c < COLS; c++) {
        const coords = getBubbleCoords(0, c);
        newGrid[0][c] = {
          x: coords.x,
          y: coords.y,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          active: true,
          row: 0,
          col: c,
        };
      }
      return newGrid;
    });
  }, []);

  useEffect(() => {
    if (shotsFired > 0 && shotsFired % shotsLimit === 0) {
      advanceGrid();
    }
  }, [shotsFired, advanceGrid, shotsLimit]);

  // Game Loop
  useEffect(() => {
    if (gameState !== 'playing') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const update = () => {
      if (currentProjectile) {
        let nextX = currentProjectile.x + currentProjectile.vx;
        let nextY = currentProjectile.y + currentProjectile.vy;

        // Wall bounce
        if (nextX < BUBBLE_RADIUS || nextX > CANVAS_WIDTH - BUBBLE_RADIUS) {
          currentProjectile.vx *= -1;
          nextX = currentProjectile.x + currentProjectile.vx;
        }

        // Top collision
        if (nextY < BUBBLE_RADIUS) {
          snapToGrid(currentProjectile.x, BUBBLE_RADIUS, currentProjectile.color);
          setCurrentProjectile(null);
        } else {
          // Grid collision
          let collided = false;
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const b = grid[r][c];
              if (b && b.active) {
                const dist = Math.sqrt((nextX - b.x) ** 2 + (nextY - b.y) ** 2);
                if (dist < BUBBLE_RADIUS * 2) {
                  snapToGrid(currentProjectile.x, currentProjectile.y, currentProjectile.color);
                  setCurrentProjectile(null);
                  collided = true;
                  break;
                }
              }
            }
            if (collided) break;
          }

          if (!collided) {
            currentProjectile.x = nextX;
            currentProjectile.y = nextY;
          }
        }
      }

      draw();
      animationFrameId = requestAnimationFrame(update);
    };

    const draw = () => {
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Draw Grid
      grid.forEach((row) => {
        row.forEach((b) => {
          if (b && b.active) {
            drawBubble(ctx, b.x, b.y, b.color);
          }
        });
      });

      // Draw Shooter
      ctx.beginPath();
      ctx.arc(SHOOTER_X, SHOOTER_Y, BUBBLE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = currentColor;
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw Trajectory
      if (!currentProjectile && gameState === 'playing') {
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 2;

        let simX = SHOOTER_X;
        let simY = SHOOTER_Y;
        const angle = Math.atan2(mousePos.y - SHOOTER_Y, mousePos.x - SHOOTER_X);
        let simVX = Math.cos(angle) * 5;
        let simVY = Math.sin(angle) * 5;
        
        ctx.moveTo(simX, simY);

        let hit = false;
        let steps = 0;
        while (!hit && steps < 200) {
          simX += simVX;
          simY += simVY;
          steps++;

          if (simX < BUBBLE_RADIUS || simX > CANVAS_WIDTH - BUBBLE_RADIUS) {
            simVX *= -1;
            ctx.lineTo(simX, simY);
          }

          if (simY < BUBBLE_RADIUS) {
            ctx.lineTo(simX, simY);
            hit = true;
          }

          // Check grid collision in simulation
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const b = grid[r][c];
              if (b) {
                const dist = Math.sqrt((simX - b.x) ** 2 + (simY - b.y) ** 2);
                if (dist < BUBBLE_RADIUS * 1.8) {
                  ctx.lineTo(simX, simY);
                  hit = true;
                  break;
                }
              }
            }
            if (hit) break;
          }
        }
        
        if (!hit) ctx.lineTo(simX, simY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw landing indicator
        if (hit) {
          ctx.beginPath();
          ctx.arc(simX, simY, 4, 0, Math.PI * 2);
          ctx.fillStyle = 'white';
          ctx.fill();
        }
      }

      // Draw Projectile
      if (currentProjectile) {
        drawBubble(ctx, currentProjectile.x, currentProjectile.y, currentProjectile.color);
      }
    };

    const drawBubble = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string) => {
      ctx.beginPath();
      ctx.arc(x, y, BUBBLE_RADIUS - 1, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      
      // Shine
      const gradient = ctx.createRadialGradient(x - BUBBLE_RADIUS/3, y - BUBBLE_RADIUS/3, 2, x, y, BUBBLE_RADIUS);
      gradient.addColorStop(0, 'rgba(255,255,255,0.4)');
      gradient.addColorStop(1, 'rgba(0,0,0,0.1)');
      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    update();
    return () => cancelAnimationFrame(animationFrameId);
  }, [gameState, grid, currentProjectile, currentColor, nextColor, mousePos]);

  const snapToGrid = (x: number, y: number, color: string) => {
    let bestDist = Infinity;
    let bestRow = -1;
    let bestCol = -1;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!grid[r][c]) {
          const coords = getBubbleCoords(r, c);
          const dist = Math.sqrt((x - coords.x) ** 2 + (y - coords.y) ** 2);
          if (dist < bestDist) {
            bestDist = dist;
            bestRow = r;
            bestCol = c;
          }
        }
      }
    }

    if (bestRow !== -1) {
      const coords = getBubbleCoords(bestRow, bestCol);
      const newGrid = [...grid];
      newGrid[bestRow][bestCol] = {
        x: coords.x,
        y: coords.y,
        color,
        active: true,
        row: bestRow,
        col: bestCol,
      };
      
      const matches = findMatches(bestRow, bestCol, color, newGrid);
      if (matches.length >= 3) {
        matches.forEach(m => {
          newGrid[m.row][m.col] = null;
        });
        const matchPoints = matches.length * 10;
        setScore(s => s + matchPoints);
        
        // Reward extra bubbles for big matches
        if (matches.length >= 4) {
          setBubblesLeft(prev => prev + (matches.length - 2));
        }

        // Add floating score for match
        const matchCenter = getBubbleCoords(bestRow, bestCol);
        setFloatingScores(prev => [...prev, { 
          id: Date.now(), 
          x: matchCenter.x, 
          y: matchCenter.y, 
          points: matchPoints 
        }]);

        handleFloatingBubbles(newGrid);
        checkWin(newGrid);
        
        if (matches.length >= 5) {
          confetti({
            particleCount: 50,
            spread: 60,
            origin: { y: 0.6 },
            colors: [color, '#FFFFFF']
          });
        }
      }

      // Check Game Over
      if (bestRow >= ROWS - 1) {
        setGameState('gameover');
      }

      setGrid(newGrid);
    }
  };

  const findMatches = (row: number, col: number, color: string, currentGrid: (Bubble | null)[][]) => {
    const matches: { row: number, col: number }[] = [];
    const visited = new Set<string>();
    const queue = [{ row, col }];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const key = `${curr.row},${curr.col}`;
      if (visited.has(key)) continue;
      visited.add(key);

      const b = currentGrid[curr.row][curr.col];
      if (b && b.color === color) {
        matches.push({ row: curr.row, col: curr.col });
        const neighbors = getNeighbors(curr.row, curr.col);
        neighbors.forEach(n => {
          if (currentGrid[n.row] && currentGrid[n.row][n.col]) {
            queue.push(n);
          }
        });
      }
    }
    return matches;
  };

  const getNeighbors = (row: number, col: number) => {
    const neighbors: { row: number, col: number }[] = [];
    const offset = row % 2 === 0 ? [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]] : [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]];
    
    offset.forEach(([dr, dc]) => {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
        neighbors.push({ row: nr, col: nc });
      }
    });
    return neighbors;
  };

  const handleFloatingBubbles = (currentGrid: (Bubble | null)[][]) => {
    const connectedToTop = new Set<string>();
    const queue: { row: number, col: number }[] = [];

    // Start from top row
    for (let c = 0; c < COLS; c++) {
      if (currentGrid[0][c]) {
        queue.push({ row: 0, col: c });
      }
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const key = `${curr.row},${curr.col}`;
      if (connectedToTop.has(key)) continue;
      connectedToTop.add(key);

      const neighbors = getNeighbors(curr.row, curr.col);
      neighbors.forEach(n => {
        if (currentGrid[n.row] && currentGrid[n.row][n.col]) {
          queue.push(n);
        }
      });
    }

    // Remove bubbles not connected to top
    let floatingCount = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (currentGrid[r][c] && !connectedToTop.has(`${r},${c}`)) {
          const b = currentGrid[r][c]!;
          currentGrid[r][c] = null;
          floatingCount++;
          
          // Add individual floating score for each dropped bubble
          setFloatingScores(prev => [...prev, { 
            id: Math.random(), 
            x: b.x, 
            y: b.y, 
            points: 20 
          }]);
        }
      }
    }
    if (floatingCount > 0) {
      setScore(s => s + floatingCount * 20);
      // Reward bubbles for dropping clusters
      setBubblesLeft(prev => prev + Math.floor(floatingCount / 2));
      checkWin(currentGrid);
    }
  };

  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    setMousePos({
      x: clientX - rect.left,
      y: clientY - rect.top,
    });
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Background Glow */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-500/10 blur-[120px] rounded-full" />
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Header */}
        <div className="flex justify-between items-center mb-6 px-2">
          <div className="flex flex-col">
            <h1 className="text-2xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">
              BUBBLE BURST
            </h1>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-mono">Phase {level}</span>
              <div className="h-1 w-1 rounded-full bg-white/20" />
              <span className="text-[10px] uppercase tracking-[0.2em] text-blue-400 font-mono">Balls: {bubblesLeft}</span>
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-white/40 font-mono">Score</div>
              <div className="text-xl font-mono font-bold">{score.toLocaleString()}</div>
            </div>
            <button 
              onClick={() => setIsMuted(!isMuted)}
              className="p-2 rounded-full bg-white/5 hover:bg-white/10 transition-colors"
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>
        </div>

        {/* Game Area */}
        <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-black/40 backdrop-blur-xl shadow-2xl">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            onMouseMove={handleMouseMove}
            onTouchMove={handleMouseMove}
            onClick={shoot}
            className="w-full cursor-crosshair touch-none"
          />

          {/* Floating Scores */}
          <AnimatePresence>
            {floatingScores.map((fs) => (
              <motion.div
                key={fs.id}
                initial={{ opacity: 1, y: fs.y - 20, x: fs.x }}
                animate={{ opacity: 0, y: fs.y - 60 }}
                exit={{ opacity: 0 }}
                onAnimationComplete={() => {
                  setFloatingScores(prev => prev.filter(p => p.id !== fs.id));
                }}
                className="absolute pointer-events-none text-yellow-400 font-bold text-lg z-30 drop-shadow-md"
                style={{ left: 0, top: 0, transform: `translate(${fs.x}px, ${fs.y}px)` }}
              >
                +{fs.points}
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Overlays */}
          <AnimatePresence>
            {gameState === 'start' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md z-20"
              >
                <div className="mb-8 text-center">
                  <motion.div 
                    animate={{ scale: [1, 1.05, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 mx-auto mb-4 flex items-center justify-center shadow-[0_0_40px_rgba(59,130,246,0.5)]"
                  >
                    <Play size={40} fill="white" />
                  </motion.div>
                  <h2 className="text-3xl font-bold mb-2">Ready to Burst?</h2>
                  <p className="text-white/60 text-sm max-w-[200px] mx-auto">Match 3 or more bubbles to clear the board.</p>
                </div>
                <button
                  onClick={startGame}
                  className="px-8 py-3 rounded-full bg-white text-black font-bold hover:scale-105 transition-transform active:scale-95"
                >
                  START GAME
                </button>
              </motion.div>
            )}

            {gameState === 'gameover' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 backdrop-blur-lg z-20"
              >
                <Trophy size={64} className="text-white/20 mb-4" />
                <h2 className="text-4xl font-bold mb-2">Phase Failed</h2>
                <div className="text-white/60 mb-8 flex flex-col items-center">
                  <span className="text-xs uppercase tracking-widest mb-1">Final Score</span>
                  <span className="text-3xl font-mono font-bold text-white">{score.toLocaleString()}</span>
                </div>
                <button
                  onClick={startGame}
                  className="flex items-center gap-2 px-8 py-3 rounded-full bg-blue-600 text-white font-bold hover:bg-blue-500 transition-colors"
                >
                  <RotateCcw size={20} />
                  RESTART FROM PHASE 1
                </button>
              </motion.div>
            )}

            {gameState === 'phasecomplete' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 backdrop-blur-lg z-20"
              >
                <Trophy size={64} className="text-yellow-500 mb-4" />
                <h2 className="text-4xl font-bold mb-2 text-center">Phase {level}<br/>Complete!</h2>
                <div className="text-white/60 mb-8 flex flex-col items-center">
                  <span className="text-xs uppercase tracking-widest mb-1">Current Score</span>
                  <span className="text-3xl font-mono font-bold text-white">{score.toLocaleString()}</span>
                </div>
                <button
                  onClick={startNextPhase}
                  className="flex items-center gap-2 px-8 py-3 rounded-full bg-green-600 text-white font-bold hover:bg-green-500 transition-colors"
                >
                  <Play size={20} fill="white" />
                  START NEXT PHASE
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Controls */}
        <div className="mt-6 flex justify-between items-center px-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full border-2 border-white/20 flex items-center justify-center bg-black/40">
                <div 
                  className="w-6 h-6 rounded-full shadow-inner" 
                  style={{ backgroundColor: currentColor }}
                />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono">Current</span>
                <span className="text-xs font-bold">Bubble</span>
              </div>
            </div>

            <button 
              onClick={swapBubbles}
              disabled={!!currentProjectile || gameState !== 'playing'}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-all active:scale-90 disabled:opacity-30 disabled:pointer-events-none border border-white/10"
            >
              <RotateCcw size={16} className="text-blue-400" />
            </button>

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center bg-black/20">
                <div 
                  className="w-4 h-4 rounded-full shadow-inner opacity-60" 
                  style={{ backgroundColor: nextColor }}
                />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono">Next</span>
                <span className="text-xs font-bold">Bubble</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <button className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors border border-white/5">
              <Settings size={20} className="text-white/60" />
            </button>
            <button className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 transition-colors border border-white/5">
              <Info size={20} className="text-white/60" />
            </button>
          </div>
        </div>
      </div>

      {/* Instructions */}
      <div className="mt-12 text-center max-w-xs">
        <p className="text-[10px] uppercase tracking-[0.3em] text-white/20 font-mono leading-relaxed">
          Aim with mouse or touch. Click to shoot. Clear all bubbles to advance.
        </p>
      </div>
    </div>
  );
}
