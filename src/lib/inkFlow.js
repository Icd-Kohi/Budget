// Lagrangian tracers in a periodic channel. Distances are in channel heights,
// velocities in heights per second. Vortices and tracers move in the same field.
const length = 3.4;
const cols = 170;
const rows = 60;
const stride = cols + 1;
const spacing = length / cols;
const layers = 3;
const wrap = (x) => x - length * Math.floor(x / length);
const { sin, cos, min, max } = Math;

export function createFlow(width, height) {
  let seed = 489;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = min(145000, Math.round(width * height * 0.185));
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const age = new Float32Array(count);
  const life = new Float32Array(count);
  const brightness = new Float32Array(count);
  const drift = new Float32Array(count);
  const u = new Float32Array(stride * (rows + 1));
  const v = new Float32Array(u.length);
  const bands = new Float32Array(stride * layers);
  const visibility = new Float32Array(width);
  const falloff = width / height < 2 ? 1.5 : 1.84;
  for (let i = 0; i < width; i++) {
    visibility[i] = min(1, Math.abs((2 * i) / width - 1) * falloff) ** 3;
  }
  const density = new Float32Array(width * height);
  const image = new ImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const palette = new Uint32Array(1024);
  const colors = new Uint8ClampedArray(palette.buffer);
  for (let i = 1; i < palette.length; i++) {
    const light = 1 - Math.exp(-i / 190);
    colors.set([213 + 42 * light, 17 + 23 * light, 39 + 29 * light, 255 * light], i * 4);
  }
  let time = 0;
  const wakes = [];
  const vortices = Array.from({ length: 22 }, (_, i) => ({
    x: ((i + random()) * length) / 22,
    y: (random() - 0.5) * 0.38,
    radius: 0.045 + random() * 0.095,
    spin: (i % 2 ? 1 : -1) * (0.09 + random() * 0.12),
    phase: random() * 6.28,
  }));

  function emit(i) {
    x[i] = random() * length;
    // Dense leading filaments, looser ink behind them and a few stray grains.
    const filament = i % layers === 1;
    const distance = random() ** 2.7;
    y[i] = (filament ? 0.04 - 0.1 * distance : 0.185 * distance - 0.035) + (random() - 0.5) * 0.008;
    if (random() < 0.11) y[i] += (random() - 0.5) * 0.49;
    age[i] = 0;
    life[i] = 4 + random() * 6;
    drift[i] = 0.83 + (i % layers) * 0.16 + random() * 0.095;
    brightness[i] = (0.23 + random() ** 2 * 1.45) * (filament ? 1.4 : 0.85);
  }

  // Sample the horizontal current and the tangential flow around each moving
  // vortex once per grid node. The field is interpolated by all the particles.
  function updateField() {
    for (let j = 0; j <= rows; j++) {
      const y = (j - rows / 2) * spacing;
      const start = j * stride;
      u.fill(0.15 + 0.034 * cos(17 * y + 0.43 * time), start, start + stride);
      v.fill(-0.18 * y, start, start + stride);
    }
    for (const eddy of vortices.concat(wakes)) {
      const r = eddy.radius;
      const reach = Math.ceil((2.6 * r) / spacing);
      const cx = Math.floor(eddy.x / spacing),
        cy = Math.floor(eddy.y / spacing + rows / 2);
      const strength = (eddy.spin * (0.7 + 0.3 * sin(eddy.phase + time * 0.67)) * 1.65) / r;
      for (let j = max(0, cy - reach); j <= min(rows, cy + reach); j++) {
        const dy = (j - rows / 2) * spacing - eddy.y;
        for (let k = cx - reach; k <= cx + reach; k++) {
          const dx = k * spacing - eddy.x;
          const d2 = (dx * dx + dy * dy) / (r * r);
          if (d2 >= 6.25) continue;
          const w = (strength * (1 - d2 / 6.25) ** 2) / (1 + 0.5 * d2);
          const index = j * stride + ((k + cols) % cols);
          u[index] -= dy * w;
          v[index] += dx * w;
        }
      }
    }
    for (let j = 0; j <= rows; j++) {
      u[j * stride + cols] = u[j * stride];
      v[j * stride + cols] = v[j * stride];
    }
  }

  function advance(dt) {
    time += dt;
    updateField();
    for (const eddy of vortices) {
      const k = Math.round(eddy.x / spacing) + stride * Math.round(eddy.y / spacing + rows / 2);
      eddy.x = wrap(eddy.x + dt * (0.74 * u[k] + 0.028 * sin(eddy.phase + 0.3 * time)));
      eddy.y = max(-0.29, min(0.29, eddy.y + dt * (v[k] + 0.038 * sin(eddy.phase + 0.56 * time))));
    }
    for (let i = wakes.length - 1; i >= 0; i--) {
      const wake = wakes[i];
      wake.x = wrap(wake.x + dt * 0.15);
      wake.radius += dt * 0.055;
      wake.spin *= Math.exp(-dt * 1.75);
      if (Math.abs(wake.spin) < 0.012) wakes.splice(i, 1);
    }
    for (let i = 0; i < count; i++) {
      age[i] += dt;
      if (age[i] >= life[i]) emit(i);
      const gx = x[i] / spacing,
        gy = y[i] / spacing + rows / 2;
      const col = gx | 0,
        row = gy | 0;
      const k = row * stride + col;
      const fx = gx - col,
        fy = gy - row;
      const a = (1 - fx) * (1 - fy),
        b = fx * (1 - fy),
        c = (1 - fx) * fy,
        d = fx * fy;
      const dx = a * u[k] + b * u[k + 1] + c * u[k + stride] + d * u[k + stride + 1];
      const dy = a * v[k] + b * v[k + 1] + c * v[k + stride] + d * v[k + stride + 1];
      x[i] = wrap(x[i] + dt * drift[i] * dx);
      y[i] += dt * dy * (i % layers === 1 ? 0.38 : 1);
      if (Math.abs(y[i]) > 0.55) emit(i);
    }
  }

  // Three sheets cross at different depths. Each has its own path and speed.
  function paths() {
    for (let k = 0; k <= cols; k++) {
      const t = k / cols;
      const mid = 0.51 - 0.148 * sin(7.9 * t - 4.4 - 0.38 * sin(time * 0.38)) - 0.105 * (2 * t - 1);
      for (let layer = 0; layer < layers; layer++) {
        const z = layer - 1;
        bands[layer * stride + k] =
          mid +
          z * 0.067 +
          0.108 * sin(15 * t + 1.46 * z + 0.45 - time * (0.46 + z * 0.085)) +
          0.054 * sin(23 * t + 2.3 * z - 1.4 - time * 0.73) +
          0.024 * cos(32 * t + 0.9 * z - time * 0.36);
      }
    }
  }

  // Deposit each moving grain at subpixel precision, accumulating ink where
  // currents cross. No previous-frame image or texture is used.
  function render() {
    paths();
    density.fill(0);
    for (let i = 0; i < count; i++) {
      const t = x[i] / length,
        gx = t * cols,
        col = gx | 0;
      const k = (i % layers) * stride + col;
      const py = (bands[k] + (bands[k + 1] - bands[k]) * (gx - col) + y[i]) * height;
      const px = t * width;
      if (py < 0 || py >= height - 1 || px >= width - 1) continue;
      const ix = px | 0,
        iy = py | 0,
        fx = px - ix,
        fy = py - iy;
      const amount =
        brightness[i] *
        visibility[ix] *
        min(1, age[i] * 1.7, life[i] - age[i], py / (height * 0.17), (height - py) / (height * 0.17));
      const index = iy * width + ix;
      density[index] += amount * (1 - fx) * (1 - fy);
      density[index + 1] += amount * fx * (1 - fy);
      density[index + width] += amount * (1 - fx) * fy;
      density[index + width + 1] += amount * fx * fy;
    }
    for (let i = 0; i < pixels.length; i++) pixels[i] = palette[min(1023, (density[i] * 530) | 0)];
    return image;
  }

  function disturb(px, py, force) {
    // Stir whichever sheet is nearest, then let the vortex widen and decay.
    const gx = min(cols - 1, max(0, Math.round((px / width) * cols)));
    let nearest = Infinity;
    for (let layer = 0; layer < layers; layer++) {
      const dy = py / height - bands[layer * stride + gx];
      if (Math.abs(dy) < Math.abs(nearest)) nearest = dy;
    }
    const previous = wakes.at(-1);
    const center = (px / width) * length;
    if (
      Math.abs(nearest) < 0.33 &&
      (!previous || force > 1 || Math.hypot(previous.x - center, previous.y - nearest) > 0.13)
    ) {
      wakes.push({
        x: center,
        y: nearest,
        radius: 0.135,
        spin: force > 1 ? 0.85 : 0.37,
        phase: 1.57 - time * 0.67,
      });
      if (wakes.length > 5) wakes.shift();
    }
    const radius = min(width * 0.16, height * 0.24);
    for (let i = 0; i < count; i++) {
      const dx = (x[i] / length) * width - px;
      if (Math.abs(dx) >= radius) continue;
      const gx = x[i] / spacing,
        col = gx | 0,
        k = (i % layers) * stride + col;
      const dy = (bands[k] + (bands[k + 1] - bands[k]) * (gx - col) + y[i]) * height - py;
      const d2 = (dx * dx + dy * dy) / (radius * radius);
      if (d2 >= 1) continue;
      const w = force * (1 - d2) ** 2;
      x[i] = wrap(x[i] + ((dx * 0.4 - dy) * w * length) / width);
      y[i] = max(-0.55, min(0.55, y[i] + ((dy * 0.4 + dx) * w) / height));
    }
  }
  for (let i = 0; i < count; i++) {
    emit(i);
    age[i] = random() * life[i];
  }
  // Begin with developed eddies instead of a flat initial stream.
  for (let i = 0; i < 22; i++) advance(0.105);
  return { advance, render, disturb };
}
