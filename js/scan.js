// Camera barcode scanning via ZXing (iOS Safari has no BarcodeDetector).
const Scan = (() => {
  let reader = null, active = false;

  async function start(videoEl, onCode) {
    if (!window.ZXing) throw new Error('Scanner library missing');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera not available (needs https)');
    }
    const hints = new Map();
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8]);
    reader = new ZXing.BrowserMultiFormatReader(hints, 300);
    active = true;
    await reader.decodeFromConstraints(
      { video: { facingMode: { ideal: 'environment' } }, audio: false },
      videoEl,
      (result) => {
        if (active && result) {
          const text = result.getText();
          if (/^97[89]\d{10}$/.test(text)) { stop(); onCode(text); }
        }
      }
    );
  }

  function stop() {
    active = false;
    if (reader) { try { reader.reset(); } catch (e) {} reader = null; }
  }

  return { start, stop };
})();
