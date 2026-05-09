const fs = require('fs');
const path = require('path');

function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function readFileAsDataUri(filePath) {
  if (!filePath) return null;
  // Be defensive about stored paths:
  // - DB paths may be like "uploads\\applications\\x.png"
  // - or "uploads/applications/x.png"
  // - or "/uploads/applications/x.png" (leading slash breaks Windows resolution)
  // Normalize and resolve against project root.
  const cleaned = String(filePath).replace(/^[\\/]+/, '');
  const abs = path.isAbsolute(cleaned) ? cleaned : path.resolve(process.cwd(), cleaned);
  if (!fs.existsSync(abs)) return null;
  const buf = fs.readFileSync(abs);
  const ext = path.extname(abs).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : 'application/octet-stream';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function genericLogoDataUri(examPrefix = 'EXAM') {
  const safe = String(examPrefix || 'EXAM').toUpperCase().slice(0, 6);
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84">
    <defs>
      <style>
        .t{font:700 14px Arial, Helvetica, sans-serif;}
        .s{font:600 9px Arial, Helvetica, sans-serif;}
      </style>
    </defs>
    <rect x="2" y="2" width="80" height="80" rx="12" fill="#ffffff" stroke="#111827" stroke-width="2"/>
    <rect x="10" y="10" width="64" height="64" rx="10" fill="#f3f4f6" stroke="#111827" stroke-width="1.5"/>
    <text x="42" y="44" text-anchor="middle" class="t" fill="#111827">${safe}</text>
    <text x="42" y="58" text-anchor="middle" class="s" fill="#374151">ONLINE FORM</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function formatDateGB(dateLike) {
  if (!dateLike) return '—';
  const t = new Date(dateLike);
  if (Number.isNaN(t.getTime())) return '—';
  return t.toLocaleDateString('en-GB');
}

function renderApplicationFormHtml({ portalApplicationId, app, exam, examPrefix }) {
  const photoData = readFileAsDataUri(app.photo_path);
  const signData = readFileAsDataUri(app.signature_path);
  const year = new Date().getFullYear();
  const headerName = String(examPrefix || exam?.title || 'EXAM').trim();
  const logoData = genericLogoDataUri(examPrefix || headerName);

  const mobile = app.phone ? `+91 ${escapeHtml(app.phone)}` : '—';

  // Mirrors the "Final Review" structure, but using printable tables.
  return `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(portalApplicationId || app.application_number || 'Application')}</title>
      <style>
        @page { size: A4; margin: 18mm 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 12px; }
        .header { display:flex; align-items:center; gap:14px; border-bottom: 2px solid #111827; padding-bottom: 10px; }
        .logo { width: 64px; height: 64px; }
        .title { flex:1; text-align:center; }
        .title h1 { margin:0; font-size: 18px; letter-spacing: 0.2px; }
        .title .sub { margin-top: 4px; font-size: 12px; color:#374151; }
        .meta { margin-top: 12px; border:1px solid #111827; }
        .meta td { padding: 8px 10px; }
        .meta .label { width: 180px; font-weight: 700; }
        .meta .value { font-weight: 700; font-size: 14px; }
        .sectionTitle { background: #f3f4f6; font-weight: 700; padding: 8px 10px; border:1px solid #111827; border-bottom:none; margin-top: 14px; }
        table.form { width: 100%; border-collapse: collapse; table-layout: fixed; border:1px solid #111827; }
        table.form td, table.form th { border: 1px solid #111827; padding: 8px 10px; vertical-align: top; }
        .k { color:#374151; font-size: 10px; margin-bottom: 4px; }
        .v { font-weight: 600; }
        .docBox { height: 110px; border: 1px solid #111827; display:flex; align-items:center; justify-content:center; background:#fff; overflow:hidden; }
        .docBox img { max-height: 100%; max-width: 100%; object-fit: contain; }
        .verified { font-weight: 700; color: #065f46; }
        .notUploaded { font-weight: 700; color: #6b7280; }
        .small { font-size: 10px; color:#374151; }
      </style>
    </head>
    <body>
      <div class="header">
        <img class="logo" src="${logoData}" alt="Exam Logo" />
        <div class="title">
          <h1>${escapeHtml(headerName)} - Online Application Form ${year}</h1>
          <div class="sub">&nbsp;</div>
        </div>
        <div style="width:64px"></div>
      </div>

      <table class="meta" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td class="label">Application Details</td>
          <td>
            <div class="small">Application ID</div>
            <div class="value">${escapeHtml(portalApplicationId || 'UPSC-2026-____')}</div>
            <div class="small" style="margin-top:6px;">
              Exam: <span class="v">${escapeHtml(exam?.title || '')}</span>
            </div>
          </td>
        </tr>
      </table>

      <div class="sectionTitle">SECTION 1: Personal Details</div>
      <table class="form">
        <tr>
          <td>
            <div class="k">Candidate's Name</div>
            <div class="v">${escapeHtml(app.name || '—')}</div>
          </td>
          <td>
            <div class="k">Gender</div>
            <div class="v">${escapeHtml(app.gender || '—')}</div>
          </td>
          <td>
            <div class="k">Category</div>
            <div class="v">${escapeHtml(app.category || '—')}</div>
          </td>
        </tr>
        <tr>
          <td>
            <div class="k">Date of Birth</div>
            <div class="v">${escapeHtml(formatDateGB(app.dob))}</div>
          </td>
          <td>
            <div class="k">Nationality</div>
            <div class="v">Indian</div>
          </td>
          <td>
            <div class="k">Application Status</div>
            <div class="v">${app.is_submitted ? 'Submitted' : 'In Review'}</div>
          </td>
        </tr>
      </table>

      <div class="sectionTitle">SECTION 2: Contact Details</div>
      <table class="form">
        <tr>
          <td>
            <div class="k">Email Address</div>
            <div class="v">${escapeHtml(app.email || '—')}</div>
          </td>
          <td>
            <div class="k">Mobile Number</div>
            <div class="v">${mobile}</div>
          </td>
        </tr>
      </table>

      <div class="sectionTitle">SECTION 3: Academic Details</div>
      <table class="form">
        <tr>
          <td>
            <div class="k">10th Roll Number</div>
            <div class="v">${escapeHtml(app.roll_10th || '—')}</div>
          </td>
          <td>
            <div class="k">12th Roll Number</div>
            <div class="v">${escapeHtml(app.roll_12th || '—')}</div>
          </td>
        </tr>
        <tr>
          <td>
            <div class="k">10th Standard Percentage</div>
            <div class="v">${escapeHtml(app.marks_10th ?? '—')}</div>
          </td>
          <td>
            <div class="k">12th Standard Percentage</div>
            <div class="v">${escapeHtml(app.marks_12th ?? '—')}</div>
          </td>
        </tr>
      </table>

      <div class="sectionTitle">SECTION 4: Documents</div>
      <table class="form">
        <tr>
          <td style="width:50%">
            <div class="k" style="font-weight:700; color:#111827;">PHOTOGRAPH</div>
            <div class="docBox">
              ${photoData ? `<img src="${photoData}" alt="Photograph" />` : `<div class="small">No photo uploaded</div>`}
            </div>
            <div style="margin-top:6px; display:flex; justify-content:space-between;">
              <span class="small">${escapeHtml(app.photo_path ? `[${String(app.photo_path).split(/[\\\\/]/).pop()}]` : '')}</span>
              <span class="${photoData ? 'verified' : 'notUploaded'}">${photoData ? 'Verified' : 'Not Uploaded'}</span>
            </div>
          </td>
          <td style="width:50%">
            <div class="k" style="font-weight:700; color:#111827;">SIGNATURE</div>
            <div class="docBox">
              ${signData ? `<img src="${signData}" alt="Signature" />` : `<div class="small">No signature uploaded</div>`}
            </div>
            <div style="margin-top:6px; display:flex; justify-content:space-between;">
              <span class="small">${escapeHtml(app.signature_path ? `[${String(app.signature_path).split(/[\\\\/]/).pop()}]` : '')}</span>
              <span class="${signData ? 'verified' : 'notUploaded'}">${signData ? 'Verified' : 'Not Uploaded'}</span>
            </div>
          </td>
        </tr>
      </table>
    </body>
  </html>`;
}

module.exports = { renderApplicationFormHtml };

