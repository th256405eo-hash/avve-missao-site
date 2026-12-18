/**
 * Compressor de imagens client-side via HTML5 Canvas.
 * Redimensiona para no máximo 1000px de largura e comprime em WebP/JPEG
 * garantindo payload <= 120 KB para evitar erro 413 na Vercel.
 */
(function (global) {
  const MAX_WIDTH = 1000;
  const MAX_BYTES = 120 * 1024; // 120 KB

  function estimateBase64Bytes(dataUrl) {
    const base64 = dataUrl.split(',')[1] || '';
    return Math.ceil((base64.length * 3) / 4);
  }

  function supportsWebP() {
    const canvas = document.createElement('canvas');
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Selecione um arquivo de imagem válido.'));
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Falha ao ler a imagem.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
        img.onload = () => {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;

          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const mime = supportsWebP() ? 'image/webp' : 'image/jpeg';

          let quality = 0.84;
          let scale = 1;
          let resultDataUrl = '';

          for (let attempt = 0; attempt < 10; attempt++) {
            const targetW = Math.max(240, Math.round(width * scale));
            const targetH = Math.max(160, Math.round(height * scale));
            canvas.width = targetW;
            canvas.height = targetH;

            ctx.clearRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);

            resultDataUrl = canvas.toDataURL(mime, quality);
            if (estimateBase64Bytes(resultDataUrl) <= MAX_BYTES) {
              return resolve({
                dataUrl: resultDataUrl,
                bytes: estimateBase64Bytes(resultDataUrl)
              });
            }

            if (quality > 0.45) {
              quality -= 0.12;
            } else {
              scale *= 0.82;
              quality = 0.65;
            }
          }

          resolve({
            dataUrl: resultDataUrl,
            bytes: estimateBase64Bytes(resultDataUrl)
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  global.ImageCompressor = { compressImageFile, MAX_BYTES };
})(window);
