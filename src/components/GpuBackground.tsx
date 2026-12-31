import React, { useEffect, useRef } from 'react';

interface GpuBackgroundProps {
  accentHex: string;
  intensity?: 'low' | 'normal' | 'high';
  active?: boolean;
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16) || 0x38bdf8;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

const VERT_SRC = `
  attribute vec2 a_pos;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  uniform vec2 u_res;
  uniform float u_time;
  uniform vec3 u_accent;
  uniform float u_intensity;

  void main() {
    vec2 uv = gl_FragCoord.xy / max(u_res, vec2(1.0));
    vec2 p = (uv - 0.5) * 2.0;
    p.x *= u_res.x / max(u_res.y, 1.0);

    // Subtle deep atmospheric wave directly on the GPU
    float wave1 = sin(p.x * 1.9 + u_time * 0.45) * cos(p.y * 1.6 - u_time * 0.32);
    float wave2 = sin((p.x + p.y) * 1.3 - u_time * 0.25);
    float glow = (wave1 * 0.5 + wave2 * 0.5) * 0.5 + 0.5;

    // Perspective horizon grid toward the bottom danger line
    float horizon = smoothstep(0.65, -0.95, p.y);
    vec2 gridUv = vec2(p.x / max(0.35, 1.3 - uv.y), (1.0 / max(0.18, uv.y + 0.14)) + u_time * 0.38);
    vec2 g = abs(fract(gridUv * 0.9) - 0.5) / 0.04;
    float gridLine = 1.0 - min(min(g.x, g.y), 1.0);

    vec3 base = vec3(0.023, 0.043, 0.078);
    vec3 col = base;
    col += u_accent * (glow * 0.085 * u_intensity);
    col += u_accent * (gridLine * horizon * 0.16 * u_intensity);
    col += u_accent * smoothstep(0.18, 0.0, uv.y) * 0.09 * u_intensity;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const GpuBackground: React.FC<GpuBackgroundProps> = ({
  accentHex,
  intensity = 'normal',
  active = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false }) ||
      canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vert = compile(gl.VERTEX_SHADER, VERT_SRC);
    const frag = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uAccent = gl.getUniformLocation(program, 'u_accent');
    const uIntensity = gl.getUniformLocation(program, 'u_intensity');

    const [r, g, b] = hexToRgbNorm(accentHex);
    const intVal = intensity === 'low' ? 0.55 : intensity === 'high' ? 1.35 : 0.95;

    let raf = 0;
    const start = performance.now();

    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        gl.viewport(0, 0, targetW, targetH);
      }

      gl.uniform2f(uRes, targetW, targetH);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform3f(uAccent, r, g, b);
      gl.uniform1f(uIntensity, active ? intVal : intVal * 0.6);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, [accentHex, active, intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-0 opacity-90"
    />
  );
};
