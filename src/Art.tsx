import { useEffect, useRef } from "react";
import { scenes } from "./engine";
// Each landscape is a grid of fixed-width glyphs. Sample at cell centers and use denser ink in shadow.
export function Art({
  scene,
  dark,
}: {
  scene: (typeof scenes)[number];
  dark: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    function draw() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const scale = window.devicePixelRatio || 1;
      el.width = w * scale;
      el.height = h * scale;
      const c = el.getContext("2d")!;
      c.scale(scale, scale);
      const n = scenes.indexOf(scene);
      const dx = h < 150 ? 2.45 : 3,
        dy = dx * 1.42;
      c.font = "bold " + dx * 1.94 + "px monospace";
      c.textBaseline = "middle";
      const palettes = dark
        ? ["#9cafff", "#82ceb2", "#d3acfa", "#efb08d"]
        : ["#094f99", "#17594e", "#49357c", "#a24823"];
      c.fillStyle = palettes[n];
      let seed = 472;
      function rand() {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      }
      const sin = Math.sin;
      const cols = Math.ceil(w / dx);
      function ink(x: number, y: number, d: number) {
        if (d <= 0) return;
        const v = Math.min(1, d + rand() * 0.22 - 0.12);
        if (v < 0.085) return;
        c.globalAlpha = Math.min(1, 0.46 + v);
        c.fillText(" .:;i+*%#@"[Math.round(v * 9)], x, y);
      }
      const heads = [
        [0.17, 0.7, 0.52],
        [0.43, 0.58, 0.77],
        [0.66, 0.735, 0.43],
        [0.89, 0.66, 0.64],
      ];
      for (let j = 0; j < h / dy + 1; j++) {
        const y = j * dy,
          t = y / h,
          r = rand();
        for (let i = 0; i < cols; i++) {
          const x = i * dx,
            u = x / w,
            k = x / h;
          const ridge =
            0.5 -
            0.3 * Math.abs(sin(u * 5 - 2.3)) +
            0.055 * sin(u * 26) +
            0.024 * sin(k * 17) +
            0.013 * sin(k * 47);
          let d = 0;
          if (n === 2 && Math.hypot((x - w * 0.7) / h, t - 0.28) < 0.19)
            d = 0.8;
          if (t > ridge && t < 0.58) {
            const shade =
              sin(k * 16 + t * 7) +
              0.64 * sin(k * 37 - t * 14) +
              0.36 * sin(k * 71 + t * 48);
            d =
              t < ridge + 0.026
                ? 0.89
                : shade > 0.38
                  ? 0.48 + shade * 0.18
                  : t > 0.54
                    ? 0.45
                    : rand() * 0.17;
            if (n === 2) d += 0.14;
          }
          if (n === 0) {
            if (t >= 0.58)
              d =
                0.86 +
                0.32 * sin(k * 7 + r * 53) +
                0.23 * sin(k * 25 + r * 20) +
                0.23 * sin(t * 78) +
                rand() * 0.26;
            const bank =
              0.72 + 0.58 * u + 0.032 * sin(k * 5) + 0.012 * sin(k * 24);
            if (t > bank)
              d =
                t - bank < 0.04
                  ? 0.88
                  : Math.max(
                      0,
                      0.34 * sin(k * 11 + t * 35) + rand() * 0.29 - 0.08,
                    );
            if (t > 0.84 + 0.08 * sin(k * 2.9) + 0.02 * sin(k * 26) && u > 0.72)
              d = 0.12 + rand() * 0.19;
            if (
              k < 1.23 &&
              t > ridge - 0.035 &&
              t < bank &&
              t < 0.58 &&
              t > 0.17
            )
              d *= 0.18;
            for (const [a, b, size] of heads) {
              const X = (k - a - 0.08) / size,
                Y = (t - b) / size;
              const head = Math.hypot(X - 0.038, Y + 0.48) < 0.109;
              const beak =
                X > 0.1 && X < 0.245 && Math.abs(Y + 0.48) < (0.25 - X) * 0.28;
              const body =
                ((X - 0.074 * Y) / 0.143) ** 2 + ((Y + 0.19) / 0.34) ** 2 < 1;

              if (body || head || beak) {
                d = 1;
                if (
                  body &&
                  ((X - 0.083) / 0.093) ** 2 + ((Y + 0.16) / 0.325) ** 2 < 1
                )
                  d = 0.02;
                if (
                  body &&
                  Math.abs(X + 0.05 - 0.16 * Y) < 0.026 &&
                  Y > -0.4 &&
                  Y < -0.055
                )
                  d = 1;
                if (head && Math.hypot(X - 0.075, Y + 0.51) < 0.022) d = 0;
              }
              if (Math.abs(Y - 0.13) < 0.019 && X > -0.076 && X < 0.17)
                d = 0.99;
            }
          } else {
            if (t >= 0.58) d = 0.35 + 0.26 * sin(k * 3 + t * 12);
            if (
              n === 3 &&
              t > 0.58 &&
              Math.abs(u - 0.46 - 0.05 * sin(t * 9)) < (t - 0.52) * 0.25
            )
              d = 0.04;
            const a = k % 0.32,
              b = Math.floor(k / 0.32),
              top = 0.4 + 0.18 * sin(b * 32) + 0.23 * sin(b * 4);
            if (n === 1 || u < 0.2 || u > 0.78) {
              if (
                t > top &&
                Math.abs(a - 0.16) <
                  0.13 * (t - top) + 0.025 * (1 + sin(t * 63))
              )
                d = 0.96;
            }
            if (n === 2 && t < ridge && rand() < 0.009) d = 1;
          }
          ink(x, y, d);
        }
      }
    }
    const obs = new ResizeObserver(draw);
    obs.observe(el);
    draw();
    return () => obs.disconnect();
  }, [scene, dark]);
  return <canvas ref={ref} aria-hidden="true" className="art" />;
}
