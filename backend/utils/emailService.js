const nodemailer = require('nodemailer');

let cachedTransporter = null;

function getPortalName() {
  return process.env.UNIVERSITY_NAME || 'Jaypee University Examination Portal';
}

function getPortalUrl() {
  return (process.env.FRONTEND_URL || process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function getMailFrom() {
  return process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@examportal.local';
}

function isEmailEnabled() {
  return Boolean(process.env.SMTP_HOST);
}

function getTransporter() {
  if (!isEmailEnabled()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASS
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined
    });
  }
  return cachedTransporter;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailShell({ heading, intro, bodyHtml, ctaLabel, ctaUrl, footerNote }) {
  const portalName = escapeHtml(getPortalName());
  const safeHeading = escapeHtml(heading);
  const safeIntro = escapeHtml(intro);
  const safeFooter = escapeHtml(footerNote || `This is an automated update from ${getPortalName()}.`);
  const buttonHtml =
    ctaLabel && ctaUrl
      ? `<p style="margin:24px 0 8px;">
          <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:600;">
            ${escapeHtml(ctaLabel)}
          </a>
        </p>`
      : '';

  return `<!DOCTYPE html>
  <html>
    <body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827;">
      <div style="max-width:680px;margin:0 auto;padding:24px 16px;">
        <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;">
          <div style="background:#0f172a;padding:18px 24px;color:#ffffff;">
            <div style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">${portalName}</div>
            <div style="font-size:24px;font-weight:700;margin-top:8px;">${safeHeading}</div>
          </div>
          <div style="padding:24px;">
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;">${safeIntro}</p>
            <div style="font-size:15px;line-height:1.7;">${bodyHtml}</div>
            ${buttonHtml}
          </div>
          <div style="padding:16px 24px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">
            ${safeFooter}
          </div>
        </div>
      </div>
    </body>
  </html>`;
}

async function sendEmail({ to, subject, html, text }) {
  if (!to) return { skipped: true, reason: 'missing-recipient' };
  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[emailService] SMTP not configured. Skipping email to ${to}. Subject: ${subject}`);
    return { skipped: true, reason: 'smtp-not-configured' };
  }
  await transporter.sendMail({
    from: getMailFrom(),
    to,
    subject,
    html,
    text
  });
  return { skipped: false };
}

async function sendApplicationStatusEmail({ to, studentName, examTitle, status, rejectionReason }) {
  const safeName = escapeHtml(studentName || 'Student');
  const safeExam = escapeHtml(examTitle || 'your exam');
  const trackUrl = `${getPortalUrl()}/student/registered`;
  const isApproved = status === 'Approved';
  const subject = isApproved
    ? `Application Approved - ${examTitle}`
    : `Action Required - Application Update for ${examTitle}`;
  const intro = isApproved
    ? `Dear ${studentName || 'Student'}, your application has been approved.`
    : `Dear ${studentName || 'Student'}, your application needs your attention.`;
  const bodyHtml = isApproved
    ? `<p>Congratulations! Your application for <strong>${safeExam}</strong> has been approved.</p>
       <p>You can now download your admit card from the portal as soon as it is released.</p>`
    : `<p>Action Required: Your application for <strong>${safeExam}</strong> was rejected.</p>
       <p><strong>Reason:</strong> ${escapeHtml(rejectionReason || 'Please review your application and rectify the required details.')}</p>
       <p>Please log in to the portal and rectify the details before the deadline.</p>`;
  const text = isApproved
    ? `Dear ${studentName || 'Student'}, your application for ${examTitle} has been approved. You can now download your admit card from the portal when available. Track status: ${trackUrl}`
    : `Dear ${studentName || 'Student'}, your application for ${examTitle} was rejected. Reason: ${rejectionReason || 'Please review and rectify your details.'} Track status: ${trackUrl}`;

  return sendEmail({
    to,
    subject,
    html: renderEmailShell({
      heading: isApproved ? 'Application Approved' : 'Application Update Required',
      intro,
      bodyHtml: `<p>Hello ${safeName},</p>${bodyHtml}`,
      ctaLabel: isApproved ? 'Track Application' : 'Rectify Application',
      ctaUrl: trackUrl
    }),
    text
  });
}

async function sendApplicationSubmissionEmail({ to, studentName, examTitle, applicationId }) {
  const trackUrl = `${getPortalUrl()}/student/registered`;
  const subject = `Application Submitted - ${examTitle}`;
  return sendEmail({
    to,
    subject,
    html: renderEmailShell({
      heading: 'Application Submitted',
      intro: `Dear ${studentName || 'Student'}, we have received your exam application.`,
      bodyHtml: `
        <p>Your application for <strong>${escapeHtml(examTitle || 'your exam')}</strong> has been submitted successfully.</p>
        <p><strong>Application ID:</strong> ${escapeHtml(applicationId || 'Will be assigned shortly')}</p>
        <p>You can track your application status in the student portal.</p>
      `,
      ctaLabel: 'Track Application Status',
      ctaUrl: trackUrl
    }),
    text: `Dear ${studentName || 'Student'}, your application for ${examTitle} has been submitted successfully. Application ID: ${applicationId || 'Will be assigned shortly'}. Track status: ${trackUrl}`
  });
}

async function sendExamReminderEmail({ to, studentName, examTitle, examStart, applicationId }) {
  const hallUrl = `${getPortalUrl()}/student/upcoming`;
  const startText = examStart ? new Date(examStart).toLocaleString() : 'As per portal schedule';
  return sendEmail({
    to,
    subject: `Exam Reminder - ${examTitle}`,
    html: renderEmailShell({
      heading: 'Exam Reminder',
      intro: `Dear ${studentName || 'Student'}, your examination is scheduled within the next 24 hours.`,
      bodyHtml: `
        <p><strong>Exam:</strong> ${escapeHtml(examTitle || 'Scheduled Exam')}</p>
        <p><strong>Exam Time:</strong> ${escapeHtml(startText)}</p>
        <p><strong>Application ID:</strong> ${escapeHtml(applicationId || 'N/A')}</p>
        <p>Please keep your admit card ready and report to the Examination Hall on time.</p>
      `,
      ctaLabel: 'Open Examination Hall',
      ctaUrl: hallUrl
    }),
    text: `Reminder: ${examTitle} starts at ${startText}. Keep your admit card ready and open the Examination Hall here: ${hallUrl}`
  });
}

async function sendResultDeclaredEmail({ to, studentName, examTitle }) {
  const safeName = escapeHtml(studentName || 'Student');
  const safeExam = escapeHtml(examTitle || 'your exam');
  const portalUrl = getPortalUrl();

  return sendEmail({
    to,
    subject: `Your Results are Now Live - ${examTitle || 'Exam'}`,
    html: renderEmailShell({
      heading: 'Result Live',
      intro: `Dear ${safeName},`,
      bodyHtml: `<p>Your results for <strong>${safeExam}</strong> are now live.</p>
                 <p>Please log in to your account to view your marks and overall score.</p>
                 <p style="margin-top:16px;"><a href="${escapeHtml(portalUrl)}" style="color:#1d4ed8;font-weight:700;text-decoration:none;">Go to Exam Portal</a></p>`,
      ctaLabel: 'View Results',
      ctaUrl: `${portalUrl}/student/results`
    }),
    text: `Dear ${studentName || 'Student'}, your results for ${examTitle} are now live. Visit ${portalUrl}/student/results to view your marks.`
  });
}

module.exports = {
  sendEmail,
  sendApplicationStatusEmail,
  sendApplicationSubmissionEmail,
  sendExamReminderEmail,
  sendResultDeclaredEmail,
  isEmailEnabled
};
