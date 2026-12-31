// Real WebAssembly (Wasm) scoring & telemetry engine compiled directly in memory.
// Exported Wasm functions:
//   calcScore(len: i32, mult: i32, doubleFlag: i32, isBoss: i32) -> i32
//   calcMultiplier(combo: i32) -> i32
//   calcWpm(correctChars: i32, elapsedMs: i32) -> i32

interface WasmExports {
  calcScore: (len: number, mult: number, doubleFlag: number, isBoss: number) => number;
  calcMultiplier: (combo: number) => number;
  calcWpm: (correctChars: number, elapsedMs: number) => number;
}

export interface WasmRuntimeStatus {
  supported: boolean;
  ready: boolean;
  byteLength: number;
  compileMs: number;
  lastBenchmark: {
    iterations: number;
    wasmMs: number;
    jsMs: number;
    checksum: number;
  } | null;
}

// Helper to encode signed LEB128 i32 constants
function i32Const(val: number): number[] {
  const bytes: number[] = [0x41]; // i32.const
  let v = val | 0;
  let more = true;
  while (more) {
    let byte = v & 0x7f;
    v >>= 7;
    if ((v === 0 && (byte & 0x40) === 0) || (v === -1 && (byte & 0x40) !== 0)) {
      more = false;
    } else {
      byte |= 0x80;
    }
    bytes.push(byte);
  }
  return bytes;
}

function u32(val: number): number[] {
  const out: number[] = [];
  let v = val >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return out;
}

function str(s: string): number[] {
  const enc = new TextEncoder().encode(s);
  return [...u32(enc.length), ...enc];
}

function section(id: number, body: number[]): number[] {
  return [id, ...u32(body.length), ...body];
}

function buildWasmBinary(): Uint8Array {
  // Type section:
  // 0: (i32, i32, i32, i32) -> i32
  // 1: (i32) -> i32
  // 2: (i32, i32) -> i32
  const typeSection = section(1, [
    ...u32(3),
    0x60, ...u32(4), 0x7f, 0x7f, 0x7f, 0x7f, ...u32(1), 0x7f,
    0x60, ...u32(1), 0x7f, ...u32(1), 0x7f,
    0x60, ...u32(2), 0x7f, 0x7f, ...u32(1), 0x7f,
  ]);

  // Function section: map func 0->type 0, func 1->type 1, func 2->type 2
  const funcSection = section(3, [...u32(3), ...u32(0), ...u32(1), ...u32(2)]);

  // Export section
  const exportSection = section(7, [
    ...u32(3),
    ...str('calcScore'), 0x00, ...u32(0),
    ...str('calcMultiplier'), 0x00, ...u32(1),
    ...str('calcWpm'), 0x00, ...u32(2),
  ]);

  // Body 0: calcScore(len, mult, doubleFlag, isBoss)
  // (isBoss != 0 ? 250 : len * 14) * mult * (doubleFlag != 0 ? 2 : 1)
  const body0 = [
    ...u32(0), // 0 locals
    ...i32Const(250),
    0x20, 0x00, ...i32Const(14), 0x6c, // len * 14
    0x20, 0x03, // isBoss
    0x1b, // select -> picks 250 if isBoss != 0 else len * 14
    0x20, 0x01, 0x6c, // * mult
    ...i32Const(2),
    ...i32Const(1),
    0x20, 0x02, // doubleFlag
    0x1b, // select -> 2 if doubleFlag != 0 else 1
    0x6c, // * doubleBonus
    0x0b, // end
  ];

  // Body 1: calcMultiplier(combo)
  // combo >= 30 ? 5 : combo >= 20 ? 4 : combo >= 12 ? 3 : combo >= 5 ? 2 : 1
  const body1 = [
    ...u32(0),
    0x20, 0x00, ...i32Const(30), 0x4f, // combo >= 30 (ge_u)
    0x04, 0x7f, ...i32Const(5),
    0x05,
      0x20, 0x00, ...i32Const(20), 0x4f,
      0x04, 0x7f, ...i32Const(4),
      0x05,
        0x20, 0x00, ...i32Const(12), 0x4f,
        0x04, 0x7f, ...i32Const(3),
        0x05,
          0x20, 0x00, ...i32Const(5), 0x4f,
          0x04, 0x7f, ...i32Const(2),
          0x05, ...i32Const(1),
          0x0b,
        0x0b,
      0x0b,
    0x0b,
    0x0b,
  ];

  // Body 2: calcWpm(correctChars, elapsedMs)
  // denom = elapsedMs < 3000 ? 3000 : elapsedMs
  // raw = (correctChars * 12000) / denom
  // return raw > 260 ? 260 : raw
  const body2 = [
    ...u32(1), ...u32(1), 0x7f, // 1 local i32 (index 2 = raw)
    0x20, 0x00, ...i32Const(12000), 0x6c, // correctChars * 12000
    ...i32Const(3000),
    0x20, 0x01, // elapsedMs
    0x20, 0x01, ...i32Const(3000), 0x49, // elapsedMs < 3000 (lt_u)
    0x1b, // select -> 3000 if elapsedMs < 3000 else elapsedMs
    0x6e, // div_u
    0x22, 0x02, // local.tee 2
    ...i32Const(260), 0x4b, // raw > 260 (gt_u)
    0x04, 0x7f, ...i32Const(260),
    0x05, 0x20, 0x02,
    0x0b,
    0x0b,
  ];

  const codeSection = section(10, [
    ...u32(3),
    ...u32(body0.length), ...body0,
    ...u32(body1.length), ...body1,
    ...u32(body2.length), ...body2,
  ]);

  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  return new Uint8Array([...header, ...typeSection, ...funcSection, ...exportSection, ...codeSection]);
}

class WasmScoreEngine {
  private exports: WasmExports | null = null;
  private status: WasmRuntimeStatus = {
    supported: typeof WebAssembly === 'object',
    ready: false,
    byteLength: 0,
    compileMs: 0,
    lastBenchmark: null,
  };
  private initPromise: Promise<WasmRuntimeStatus> | null = null;

  init(): Promise<WasmRuntimeStatus> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      if (typeof WebAssembly !== 'object') {
        return this.status;
      }
      try {
        const bytes = buildWasmBinary();
        const t0 = performance.now();
        const { instance } = await WebAssembly.instantiate(bytes);
        const compileMs = Number((performance.now() - t0).toFixed(3));
        const exp = instance.exports as unknown as WasmExports;
        if (typeof exp.calcScore === 'function') {
          this.exports = exp;
          this.status = {
            supported: true,
            ready: true,
            byteLength: bytes.byteLength,
            compileMs,
            lastBenchmark: null,
          };
        }
      } catch {
        this.exports = null;
      }
      return this.status;
    })();
    return this.initPromise;
  }

  getStatus(): WasmRuntimeStatus {
    return this.status;
  }

  calcMultiplier(combo: number): number {
    if (this.exports) {
      return this.exports.calcMultiplier(Math.max(0, combo | 0));
    }
    return combo >= 30 ? 5 : combo >= 20 ? 4 : combo >= 12 ? 3 : combo >= 5 ? 2 : 1;
  }

  calcScore(wordLen: number, mult: number, isDouble: boolean, isBoss: boolean): number {
    if (this.exports) {
      return this.exports.calcScore(
        Math.max(0, wordLen | 0),
        Math.max(1, mult | 0),
        isDouble ? 1 : 0,
        isBoss ? 1 : 0
      );
    }
    const base = isBoss ? 250 : wordLen * 14;
    return base * mult * (isDouble ? 2 : 1);
  }

  calcWpm(correctChars: number, elapsedMs: number): number {
    if (this.exports) {
      return this.exports.calcWpm(Math.max(0, correctChars | 0), Math.max(0, Math.floor(elapsedMs)));
    }
    const mins = Math.max(0.05, elapsedMs / 60000);
    return Math.min(260, Math.round(correctChars / 5 / mins));
  }

  runBenchmark(iterations = 200000): WasmRuntimeStatus['lastBenchmark'] {
    const t0 = performance.now();
    let wasmSum = 0;
    for (let i = 0; i < iterations; i++) {
      const m = this.calcMultiplier(i & 31);
      wasmSum = (wasmSum + this.calcScore((i % 9) + 3, m, (i & 1) === 0, (i & 15) === 0)) | 0;
    }
    const wasmMs = Number((performance.now() - t0).toFixed(2));

    const t1 = performance.now();
    let jsSum = 0;
    for (let i = 0; i < iterations; i++) {
      const c = i & 31;
      const m = c >= 30 ? 5 : c >= 20 ? 4 : c >= 12 ? 3 : c >= 5 ? 2 : 1;
      const base = (i & 15) === 0 ? 250 : ((i % 9) + 3) * 14;
      jsSum = (jsSum + base * m * ((i & 1) === 0 ? 2 : 1)) | 0;
    }
    const jsMs = Number((performance.now() - t1).toFixed(2));

    this.status = {
      ...this.status,
      lastBenchmark: {
        iterations,
        wasmMs,
        jsMs,
        checksum: wasmSum === jsSum ? wasmSum : -1,
      },
    };
    return this.status.lastBenchmark;
  }
}

export const wasmEngine = new WasmScoreEngine();
