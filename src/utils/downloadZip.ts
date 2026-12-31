export async function downloadProjectZip(): Promise<{ ok: boolean; message: string; bytes?: number }> {
  try {
    const res = await fetch('/api/download-zip', {
      method: 'GET',
      cache: 'no-store',
    });

    if (!res.ok) {
      return { ok: false, message: `Server returned HTTP ${res.status}. Please retry.` };
    }

    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);

    // Verify PKZIP magic header (0x50 0x4B 0x03 0x04) before triggering download
    if (
      bytes.length < 22 ||
      bytes[0] !== 0x50 ||
      bytes[1] !== 0x4b ||
      bytes[2] !== 0x03 ||
      bytes[3] !== 0x04
    ) {
      return {
        ok: false,
        message: 'Download was intercepted or incomplete. Try opening the app in a new tab and downloading again.',
      };
    }

    const blob = new Blob([bytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pulsetype-game.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);

    return {
      ok: true,
      message: `Downloaded pulsetype-game.zip (${(bytes.length / 1024).toFixed(1)} KB).`,
      bytes: bytes.length,
    };
  } catch {
    return { ok: false, message: 'Network error while downloading ZIP. Check connection and try again.' };
  }
}
