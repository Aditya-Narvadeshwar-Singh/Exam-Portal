const puppeteer = require('puppeteer');

async function htmlToPdfBuffer(html, { title = 'Document' } = {}) {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1240, height: 1754 }); // ~A4 at 150dpi-ish
    await page.setContent(html, { waitUntil: ['domcontentloaded', 'networkidle0'] });

    // Ensure all images (photo/signature/logo) are fully decoded before printing.
    // This avoids generating a PDF with missing images or a blank render.
    await page.evaluate(async () => {
      const imgs = Array.from(document.images || []);
      await Promise.all(
        imgs.map((img) => {
          if (img.complete && img.naturalWidth > 0) return Promise.resolve();
          return new Promise((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
        })
      );
      // Decode where supported (helps with data URIs).
      await Promise.all(imgs.map((img) => (img.decode ? img.decode().catch(() => undefined) : undefined)));
    });

    await page.emulateMediaType('screen');

    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false
    });

    return Buffer.isBuffer(pdf) ? pdf : Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

module.exports = { htmlToPdfBuffer };

