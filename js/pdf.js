/* ============================================================================
   STAGE — Zero-Dependency Multi-Page PDF 1.4 Exporter
   Converts rendered HTMLCanvasElement pages into a valid multi-page PDF Blob
   with mixed page aspect ratios (points scaled cleanly to each page's ratio).
   ============================================================================ */

window.StagePDF = (() => {
  function dataUrlToBytes(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function strToBytes(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
      out[i] = str.charCodeAt(i) & 0xff;
    }
    return out;
  }

  function concatUint8(arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const result = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
      result.set(a, offset);
      offset += a.length;
    }
    return result;
  }

  /**
   * Builds a multi-page PDF Blob from an array of { canvas, width, height }.
   * Sizes each PDF page proportionally in points (longest edge = 842pt / A4 scale).
   */
  function createFromCanvases(pageEntries, jpegQuality = 0.92) {
    if (!pageEntries || !pageEntries.length) {
      throw new Error('No pages to export.');
    }

    const encoder = [];
    const offsets = [0]; // 1-indexed object byte offsets
    let cursor = 0;

    function pushBytes(bytes) {
      encoder.push(bytes);
      cursor += bytes.length;
    }

    function pushStr(str) {
      pushBytes(strToBytes(str));
    }

    function beginObj(num) {
      offsets[num] = cursor;
      pushStr(`${num} 0 obj\n`);
    }

    function endObj() {
      pushStr('\nendobj\n');
    }

    // Header (binary comment marks PDF contains raw stream bytes)
    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    // Object numbering:
    // 1 = Catalog, 2 = Pages
    // Per page i: imgObj = 3 + i*3, contentObj = 4 + i*3, pageObj = 5 + i*3
    const pageCount = pageEntries.length;
    const pageObjIds = [];

    for (let i = 0; i < pageCount; i++) {
      const { canvas } = pageEntries[i];
      const pxW = canvas.width;
      const pxH = canvas.height;
      // Map longest dimension to 842pt (A4 height) for clean viewer scaling
      const ptScale = 842 / Math.max(pxW, pxH);
      const ptW = Math.round(pxW * ptScale * 100) / 100;
      const ptH = Math.round(pxH * ptScale * 100) / 100;

      const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', jpegQuality));
      const imgId = 3 + i * 3;
      const contentId = 4 + i * 3;
      const pageId = 5 + i * 3;
      pageObjIds.push(pageId);

      // Image XObject
      beginObj(imgId);
      pushStr(
        `<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
        `/Length ${jpegBytes.length} >>\nstream\n`
      );
      pushBytes(jpegBytes);
      pushStr('\nendstream');
      endObj();

      // Page Content Stream (draws image full bleed)
      const streamStr = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im${i} Do\nQ\n`;
      beginObj(contentId);
      pushStr(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream`);
      endObj();

      // Page Dictionary
      beginObj(pageId);
      pushStr(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] ` +
        `/Resources << /XObject << /Im${i} ${imgId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
      );
      endObj();
    }

    // Pages Root (Object 2)
    beginObj(2);
    pushStr(`<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`);
    endObj();

    // Catalog (Object 1)
    beginObj(1);
    pushStr('<< /Type /Catalog /Pages 2 0 R >>');
    endObj();

    // XRef Table
    const xrefOffset = cursor;
    const totalObjs = offsets.length;
    pushStr(`xref\n0 ${totalObjs}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < totalObjs; i++) {
      const off = String(offsets[i]).padStart(10, '0');
      pushStr(`${off} 00000 n \n`);
    }

    pushStr(
      `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF`
    );

    return new Blob([concatUint8(encoder)], { type: 'application/pdf' });
  }

  return { createFromCanvases };
})();
