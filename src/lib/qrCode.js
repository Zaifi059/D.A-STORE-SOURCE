import QRCode from 'qrcode';

/** Render a scannable black-on-white QR with the standard four-module quiet zone. */
export function createQrDataUrl(payload, { width = 320 } = {}) {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 4,
    width,
    color: { dark: '#07100d', light: '#ffffff' },
  });
}
<<<<<<< HEAD
=======

>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
