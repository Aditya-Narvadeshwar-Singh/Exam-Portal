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

function formatDateTime(dateLike) {
  if (!dateLike) return '—';
  const t = new Date(dateLike);
  if (Number.isNaN(t.getTime())) return '—';
  return t.toLocaleString();
}

function computeReportingTime(startTime) {
  if (!startTime) return '—';
  const s = new Date(startTime);
  if (Number.isNaN(s.getTime())) return '—';
  return new Date(s.getTime() - 60 * 60 * 1000).toLocaleString();
}

function makeRollNo(registrationId, examId, userId) {
  const yy = new Date().getFullYear().toString().slice(-2);
  return `JU-${yy}-${String(examId).padStart(3, '0')}-${String(userId).padStart(4, '0')}-${String(registrationId).padStart(5, '0')}`;
}

async function renderHallTicketHtml({ registration, application, exam }) {
  const photoData = readFileAsDataUri(application?.photo_path);
  const signData = readFileAsDataUri(application?.signature_path);
  const rollNo = makeRollNo(registration.id, registration.exam_id, registration.user_id);

  return `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(registration.application_id || 'Hall Ticket')}</title>
      <style>
        @page { size: A4; margin: 16mm 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 12px; }
        .card { border: 2px solid #111827; }
        .header { border-bottom: 2px solid #111827; padding: 10px 12px; text-align: center; }
        .header h1 { margin: 0; font-size: 20px; }
        .header .sub { margin-top: 4px; font-size: 12px; color: #374151; }
        .title { margin-top: 8px; font-size: 14px; font-weight: 700; letter-spacing: 0.4px; }
        .section { padding: 10px 12px; border-top: 1px solid #d1d5db; }
        .section h3 { margin: 0 0 8px; font-size: 13px; }
        table { width: 100%; border-collapse: collapse; }
        td, th { border: 1px solid #111827; padding: 8px; vertical-align: top; }
        .label { font-size: 10px; color: #4b5563; }
        .value { font-size: 12px; font-weight: 700; margin-top: 2px; }
        .docRow { display: flex; gap: 12px; }
        .docBox { flex: 1; border: 1px solid #111827; padding: 8px; }
        .docBox h4 { margin: 0 0 6px; font-size: 11px; }
        .imgWrap { border: 1px solid #d1d5db; height: 120px; display:flex; align-items:center; justify-content:center; overflow:hidden; background:#fff; }
        .imgWrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
        ul { margin: 0; padding-left: 18px; }
        li { margin-bottom: 6px; }
        .footer { border-top: 1px dashed #9ca3af; margin-top: 10px; padding-top: 10px; text-align: center; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1>Jaypee University of Engineering & Technology</h1>
          <div class="sub">Department of Examination & Evaluation</div>
          <div class="title">OFFICIAL ADMIT CARD</div>
          <div class="sub">${escapeHtml(exam?.title || 'Examination')}</div>
        </div>

        <div class="section">
          <h3>Candidate Information</h3>
          <table>
            <tr>
              <td><div class="label">Full Name</div><div class="value">${escapeHtml(application?.name || '—')}</div></td>
              <td><div class="label">Application No</div><div class="value">${escapeHtml(registration.application_id || '—')}</div></td>
            </tr>
            <tr>
              <td><div class="label">Roll Number</div><div class="value">${escapeHtml(rollNo)}</div></td>
              <td><div class="label">Category</div><div class="value">${escapeHtml(application?.category || '—')}</div></td>
            </tr>
            <tr>
              <td><div class="label">Date of Birth</div><div class="value">${escapeHtml(application?.dob ? new Date(application.dob).toLocaleDateString('en-GB') : '—')}</div></td>
              <td><div class="label">Application Status</div><div class="value">Approved</div></td>
            </tr>
          </table>
        </div>

        <div class="section">
          <h3>Photo & Signature</h3>
          <div class="docRow">
            <div class="docBox">
              <h4>Candidate Photo</h4>
              <div class="imgWrap">${photoData ? `<img src="${photoData}" alt="Photo" />` : '<span>Not available</span>'}</div>
            </div>
            <div class="docBox">
              <h4>Candidate Signature</h4>
              <div class="imgWrap">${signData ? `<img src="${signData}" alt="Signature" />` : '<span>Not available</span>'}</div>
            </div>
          </div>
        </div>

        <div class="section">
          <h3>Exam Details</h3>
          <table>
            <tr>
              <td><div class="label">Exam Center</div><div class="value">Virtual / Online</div></td>
              <td><div class="label">Date of Exam</div><div class="value">${escapeHtml(formatDateTime(exam?.start_time))}</div></td>
              <td><div class="label">Reporting Time</div><div class="value">${escapeHtml(computeReportingTime(exam?.start_time))}</div></td>
              <td><div class="label">Duration</div><div class="value">${escapeHtml(exam?.duration ? `${exam.duration} minutes` : '—')}</div></td>
            </tr>
          </table>
        </div>

        <div class="section">
          <h3>Important Instructions for Candidates</h3>
          <ul>
            <li>Carry a valid photo ID proof along with this admit card.</li>
            <li>Do not refresh or close the browser window during the exam.</li>
            <li>Keep your ID proof ready for proctor verification.</li>
            <li>Electronic devices, calculators, and smart watches are strictly prohibited.</li>
            <li>Report at least 60 minutes before exam start time and follow invigilator instructions.</li>
          </ul>
          <div class="footer">
            <div style="font-size:10px;color:#4b5563;">Issued by Jaypee University Examination Cell</div>
          </div>
        </div>
      </div>
    </body>
  </html>`;
}

module.exports = { renderHallTicketHtml };

