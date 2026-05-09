function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatScore(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatMarks(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0.00';
  return n.toFixed(2);
}

function labelMethod(evaluationMethod) {
  return evaluationMethod === 'exact_match' ? 'System Verified' : 'AI Evaluated';
}

function truncateText(v, max = 130) {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

function formatDate(dateLike) {
  if (!dateLike) return '—';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB');
}

function renderResultMarksheetHtml({
  result,
  exam,
  user,
  candidateProfile,
  examResponses,
  declarationDate,
  summary
}) {
  const rows = [...(examResponses || [])].sort((a, b) => {
    // Keep stable order: by question_id asc.
    return (a.question_id ?? 0) - (b.question_id ?? 0);
  });

  const totalFinal = formatScore(summary?.obtained ?? result?.score);
  const totalMax = formatScore(summary?.max ?? result?.total_marks);
  const percentage = totalMax > 0 ? ((totalFinal / totalMax) * 100).toFixed(2) : '0.00';
  const pass = String(result?.status || '').toLowerCase() === 'pass';
  const declaration = formatDate(declarationDate);
  const rollNo =
    candidateProfile?.roll_12th ||
    candidateProfile?.roll_10th ||
    `JU-${String(user?.id || '').padStart(4, '0')}`;

  const questionRowsHtml = rows
    .map((r, idx) => {
      const question = r.question || {};
      const methodLabel = labelMethod(r.evaluation_method);
      const isExact = r.evaluation_method === 'exact_match';
      const obtained = Number(r.normalized_obtained_marks ?? 0);
      const maxMarks = Number(r.normalized_max_marks ?? 1);
      const isCorrect = isExact ? obtained > 0 : null;
      const statusText = isExact ? (isCorrect ? 'Correct' : 'Incorrect') : 'AI Feedback';
      const aiFeedback = !isExact && r.ai_suggested_feedback ? String(r.ai_suggested_feedback) : '';

      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(truncateText(question.text || `Question #${r.question_id}`))}</td>
          <td>${escapeHtml(methodLabel)}</td>
          <td>${escapeHtml(statusText)}</td>
          <td style="text-align:center;font-weight:700;">${formatMarks(obtained)}/${formatMarks(maxMarks)}</td>
        </tr>
        ${
          aiFeedback
            ? `<tr>
                 <td></td>
                 <td colspan="4" style="font-size:11px;color:#4b5563;font-style:italic;background:#fafafa;">
                   AI Feedback: ${escapeHtml(aiFeedback)}
                 </td>
               </tr>`
            : ''
        }
      `;
    })
    .join('');

  return `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(`Marksheet-${exam?.title || 'Exam'}`)}</title>
      <style>
        @page { size: A4; margin: 14mm 12mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 12px; }
        .card { border: 1.5px solid #0f172a; }
        .header { border-bottom: 2px solid #0f172a; padding: 12px 14px; }
        .header-row { display:flex; align-items:center; gap:12px; }
        .logo { width:62px; height:62px; border:2px solid #0f172a; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:16px; }
        .header-title { flex:1; text-align:center; }
        .header-title h1 { margin:0; font-size:16px; letter-spacing:0.03em; }
        .header-title h2 { margin:4px 0 0; font-size:18px; }
        .header-title .sub { margin-top:4px; font-size:11px; color:#334155; }
        .section { padding: 10px 14px; border-top: 1px solid #cbd5e1; }
        .candidate-box { border:1px solid #334155; border-radius:8px; padding:10px; background:#f8fafc; }
        .grid { display:grid; grid-template-columns:1fr 1fr; gap:8px 16px; }
        .label { font-size:10px; text-transform:uppercase; color:#475569; letter-spacing:0.05em; }
        .value { font-size:13px; font-weight:700; color:#0f172a; margin-top:2px; }
        table { width:100%; border-collapse:collapse; }
        th, td { border:1px solid #334155; padding:8px; vertical-align:top; }
        th { background:#e2e8f0; font-size:11px; text-transform:uppercase; letter-spacing:0.04em; }
        .summary-box { border:1.5px solid #1e293b; border-radius:8px; padding:10px 12px; background:#f8fafc; }
        .summary-row { display:flex; justify-content:space-between; margin:4px 0; font-size:12px; }
        .status-pass { color:#15803d; font-weight:800; }
        .status-fail { color:#b91c1c; font-weight:800; }
        .signature-box { margin-top:18px; display:flex; justify-content:flex-end; }
        .signature-inner { width:260px; text-align:center; }
        .sig-line { border-top:1px solid #111827; margin-top:28px; padding-top:4px; font-size:11px; }
        .footer-note { border-top:1px dashed #94a3b8; margin-top:12px; padding-top:8px; text-align:center; font-size:11px; color:#475569; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="header-row">
            <div class="logo">JU</div>
            <div class="header-title">
              <h2>Jaypee University</h2>
              <h1>STATEMENT OF MARKS - END SEMESTER EXAMINATION</h1>
              <div class="sub">Official Computer Generated Marksheet</div>
            </div>
            <div style="width:62px;"></div>
          </div>
        </div>

        <div class="section">
          <div class="candidate-box">
            <div class="grid">
              <div>
                <div class="label">Name</div>
                <div class="value">${escapeHtml(user?.name || '—')}</div>
              </div>
              <div>
                <div class="label">Roll Number</div>
                <div class="value">${escapeHtml(rollNo)}</div>
              </div>
              <div>
                <div class="label">Exam Name</div>
                <div class="value">${escapeHtml(exam?.title || '—')}</div>
              </div>
              <div>
                <div class="label">Date of Declaration</div>
                <div class="value">${escapeHtml(declaration)}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="section">
          <h3 style="margin:0 0 10px;font-size:13px;">Detailed Marking</h3>
          <table>
            <thead>
              <tr>
                <th style="width:48px;">Sr. No.</th>
                <th>Question Description</th>
                <th style="width:120px;">Evaluation Method</th>
                <th style="width:120px;">Status</th>
                <th style="width:110px;">Marks Obtained / Max</th>
              </tr>
            </thead>
            <tbody>
              ${questionRowsHtml}
            </tbody>
          </table>
        </div>

        <div class="section">
          <div class="summary-box">
            <div class="summary-row"><strong>Total Marks Obtained</strong><strong>${formatMarks(totalFinal)}</strong></div>
            <div class="summary-row"><span>Maximum Marks</span><strong>${formatMarks(totalMax)}</strong></div>
            <div class="summary-row"><span>Percentage</span><strong>${percentage}%</strong></div>
            <div class="summary-row">
              <span>Result Status</span>
              <strong class="${pass ? 'status-pass' : 'status-fail'}">${pass ? 'PASS' : 'FAIL'}</strong>
            </div>
            <div class="summary-row"><span>Credibility Check</span><strong>Tab Switches: ${formatScore(result?.tab_switches)} | Violations: ${formatScore(result?.violation_count)}</strong></div>
          </div>

          <div class="signature-box">
            <div class="signature-inner">
              <div class="sig-line">Controller of Examinations</div>
            </div>
          </div>

          <div class="footer-note">
            This is a computer-generated document and does not require a physical signature.
          </div>
        </div>
      </div>
    </body>
  </html>`;
}

module.exports = { renderResultMarksheetHtml };

