const canvas = document.getElementById('confetti'), g = canvas.getContext('2d');
const COLORS = ['#ff3d9a', '#2ff3e0', '#d4ff3a', '#ffffff'];
let bits = [], frame = 0, last = 0;

export function burst(amount) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  canvas.width = innerWidth; canvas.height = innerHeight;
  for (let i = 0; i < amount; i++) {
    const dir = Math.random() * Math.PI * 2, speed = 150 + Math.random() * 500;
    bits.push({ x: innerWidth / 2, y: innerHeight * 0.45, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed - 250,
      size: 6 + Math.random() * 8, turn: Math.random() * 6, color: COLORS[i % COLORS.length] });
  }
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
}
function draw(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  g.clearRect(0, 0, canvas.width, canvas.height);
  bits = bits.filter(b => b.y < canvas.height + 20);
  for (const b of bits) {
    b.vy += 1100 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += 8 * dt;
    g.save(); g.translate(b.x, b.y); g.rotate(b.turn); g.fillStyle = b.color;
    g.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2); g.restore();
  }
  frame = bits.length ? requestAnimationFrame(draw) : 0;
}
