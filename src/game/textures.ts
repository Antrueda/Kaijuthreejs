import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createArenaFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 1024);

  // Asphalt / reinforced concrete base
  ctx.fillStyle = '#313944';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle surface grain speckles
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 40 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Concrete slab expansion grid
  ctx.strokeStyle = 'rgba(18, 22, 29, 0.58)';
  ctx.lineWidth = 4;
  const step = 128;
  for (let i = 0; i <= 1024; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Subtle inner slab bevels
  ctx.strokeStyle = 'rgba(195, 210, 225, 0.08)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 1024; x += step) {
    for (let y = 0; y < 1024; y += step) {
      ctx.strokeRect(x + 4, y + 4, step - 8, step - 8);
    }
  }

  // Central proving ring markings
  ctx.save();
  ctx.translate(512, 512);
  ctx.strokeStyle = 'rgba(245, 166, 35, 0.55)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 190, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(226, 234, 244, 0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 290, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair lane lines
  ctx.strokeStyle = 'rgba(245, 166, 35, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-400, 0);
  ctx.lineTo(-200, 0);
  ctx.moveTo(200, 0);
  ctx.lineTo(400, 0);
  ctx.moveTo(0, -400);
  ctx.lineTo(0, -200);
  ctx.moveTo(0, 200);
  ctx.lineTo(0, 400);
  ctx.stroke();
  ctx.restore();

  // Perimeter yellow/dark hazard chevron border
  const border = 38;
  ctx.save();
  ctx.fillStyle = '#d98a1c';
  ctx.fillRect(0, 0, 1024, border);
  ctx.fillRect(0, 1024 - border, 1024, border);
  ctx.fillRect(0, 0, border, 1024);
  ctx.fillRect(1024 - border, 0, border, 1024);

  ctx.fillStyle = '#1b2028';
  for (let i = -1024; i < 2048; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 22, 0);
    ctx.lineTo(i + 6, border);
    ctx.lineTo(i - 16, border);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(i, 1024 - border);
    ctx.lineTo(i + 22, 1024 - border);
    ctx.lineTo(i + 6, 1024);
    ctx.lineTo(i - 16, 1024);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = -1024; i < 2048; i += 44) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(border, i + 16);
    ctx.lineTo(border, i + 38);
    ctx.lineTo(0, i + 22);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(1024 - border, i);
    ctx.lineTo(1024, i + 16);
    ctx.lineTo(1024, i + 38);
    ctx.lineTo(1024 - border, i + 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBuildingFacadeTexture(
  maxAnisotropy: number,
  damaged = false,
  baseHex = '#526071'
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Vertical concrete pilasters
  ctx.fillStyle = 'rgba(20, 26, 36, 0.35)';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);
  ctx.fillRect(122, 0, 12, 512);

  // Window rows
  const cols = 6;
  const rows = 12;
  const padX = 20;
  const gapX = 12;
  const cellW = (256 - padX * 2 - gapX * (cols - 1)) / cols;
  const cellH = 26;
  const startY = 24;
  const stepY = 38;

  for (let r = 0; r < rows; r++) {
    // Concrete spandrel ledge
    ctx.fillStyle = 'rgba(220, 232, 244, 0.08)';
    ctx.fillRect(0, startY + r * stepY + cellH + 2, 256, 4);
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (cellW + gapX);
      const y = startY + r * stepY;
      const litRoll = Math.sin(r * 13.7 + c * 9.3 + (damaged ? 2.1 : 0.0));
      if (damaged && litRoll > 0.45) {
        ctx.fillStyle = '#1b1d22'; // broken window
      } else if (litRoll > 0.35) {
        ctx.fillStyle = '#ffcf7d'; // warm office glow
      } else if (litRoll < -0.55) {
        ctx.fillStyle = '#5c9ec4'; // sky reflection
      } else {
        ctx.fillStyle = '#263445';
      }
      ctx.fillRect(x, y, cellW, cellH);

      // Subtle glare diagonal
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x, y, cellW * 0.32, cellH);
    }
  }

  // Structural crack overlay when damaged
  if (damaged) {
    ctx.strokeStyle = 'rgba(12, 12, 15, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, 120);
    ctx.lineTo(95, 195);
    ctx.lineTo(75, 270);
    ctx.lineTo(150, 340);
    ctx.lineTo(125, 430);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(95, 195);
    ctx.lineTo(175, 210);
    ctx.lineTo(220, 165);
    ctx.moveTo(150, 340);
    ctx.lineTo(215, 360);
    ctx.stroke();

    ctx.fillStyle = 'rgba(12, 10, 10, 0.45)';
    ctx.beginPath();
    ctx.arc(82, 200, 18, 0, Math.PI * 2);
    ctx.arc(154, 342, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHazardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#c8311b';
  ctx.fillRect(0, 0, 256, 256);

  // Dark metallic bands top & bottom
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillRect(0, 228, 256, 28);

  // High-contrast hazard warning stripe center
  ctx.fillStyle = '#f5b31a';
  ctx.fillRect(0, 100, 256, 56);

  ctx.fillStyle = '#1d1f24';
  for (let x = -64; x < 320; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 100);
    ctx.lineTo(x + 20, 100);
    ctx.lineTo(x + 4, 156);
    ctx.lineTo(x - 16, 156);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle grime
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(0, 32 + i * 32, 256, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 10, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 16, 0.34)');
  grad.addColorStop(1, 'rgba(6, 10, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(32, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#122033');
  grad.addColorStop(0.32, '#243c56');
  grad.addColorStop(0.56, '#58697c');
  grad.addColorStop(0.72, '#c07f54');
  grad.addColorStop(0.84, '#d99858');
  grad.addColorStop(1.0, '#3a4654');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
