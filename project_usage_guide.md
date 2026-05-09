# Project Usage Guide

This guide explains how to use the project from both account types:
- Admin
- Student

It focuses on registration, role, and practical use in the system.

---

## 1) Admin

### A. Admin Registration
Use these steps to create an admin account:
1. Open the project in your browser (frontend URL after running `npm run dev`).
2. Go to the registration page.
3. Choose the **Admin** option (if role selection is available).
4. Enter required details (for example: name, email, password, and any profile fields).
5. Submit the form.
6. Log in with the same credentials.

If the system supports only one initial admin, the first admin may be created manually by backend/database setup.

### B. Admin Role
Admin is the management role of the platform. Typical permissions include:
- Full access to dashboard and management panels.
- Create, update, and delete important records.
- Manage students and other users.
- Monitor overall activity and status.
- Configure system-level settings.

### C. Admin Uses (What Admin Can Do)
Common admin use cases:
1. **User Management**  
   Add students, update student data, activate/deactivate accounts.
2. **Data Management**  
   Create and manage records used across the system.
3. **Monitoring**  
   Track usage, submissions, or progress (depending on project modules).
4. **Maintenance**  
   Keep data organized and ensure smooth system operations.

---

## 2) Student

### A. Student Registration
Use these steps to create a student account:
1. Open the project in your browser.
2. Go to the registration page.
3. Choose the **Student** option (if role selection is available).
4. Fill in required details (for example: name, email, roll number, password).
5. Submit the form.
6. Log in using your student credentials.

In some project setups, student accounts may be created by the admin first, and students only need to log in.

### B. Student Role
Student is the regular user role. Typical permissions include:
- Access only student-specific pages/features.
- View personal data and assigned content.
- Submit required forms/tasks.
- Track own status, progress, or results.
- Update limited profile information.

### C. Student Uses (What Student Can Do)
Common student use cases:
1. **Profile Access**  
   View and update personal profile details.
2. **Task/Content Interaction**  
   Access assigned content and complete required actions.
3. **Submission/Requests**  
   Submit information and monitor submission status.
4. **Self Tracking**  
   Check personal progress and outcomes available in the system.

---

## Access Control Notes
- Admin and Student should have separate permissions.
- Students should not access admin-only routes.
- Protect backend APIs using role-based authorization.
- Hide or disable unauthorized frontend options by role.

---

## Best Practice for First-Time Setup
1. Register/create an admin account first.
2. Log in as admin and configure required base data.
3. Register/create student accounts.
4. Test both logins to verify role-based access works correctly.

---

## 3) Complete Exam Management Workflow (Admin Side)

### A. Manage Subject
Before creating exams, admin should create subjects.
1. Go to **Admin Dashboard -> Subject Management**.
2. Click **Add Subject**.
3. Enter subject details (for example: subject name, code, semester/class, status).
4. Save subject.
5. Edit/deactivate subjects when needed.

Why this is important:
- Question bank and exams are linked to subjects.
- Clean subject setup prevents wrong exam mapping.

### B. Create Question Bank
Question bank is the master collection of questions.
1. Go to **Question Bank**.
2. Select subject.
3. Add questions one by one or bulk upload (if feature exists).
4. Set question type (MCQ, descriptive, true/false, etc.).
5. Set marks, difficulty, chapter/topic, and correct answer.
6. Save and review questions.

Recommended practice:
- Keep tags like chapter/topic for easy exam generation.
- Maintain balanced difficulty (easy/medium/hard).
- Verify correct answers before publishing.

### C. Create Exam
After subjects and question bank are ready:
1. Go to **Exam Management -> Create Exam**.
2. Select exam name, subject, total marks, duration, and instructions.
3. Choose exam mode/rules (negative marking, random order, attempt limit).
4. Attach questions:
   - Manual selection from question bank, or
   - Auto-generation by rule (count + difficulty split).
5. Set exam schedule (start date/time and end date/time).
6. Publish exam.

### D. Manage Applications
Students usually apply/register for exam attempts.
1. Open **Application Management**.
2. Review incoming registrations.
3. Verify eligibility fields (profile, fee, subject mapping, documents).
4. Approve / reject / mark pending.
5. Send correction request to student if data is wrong.

---

## 4) Student Exam Registration Workflow

### A. How Student Registers for Exam
1. Student logs in.
2. Opens **Exam Registration**.
3. Selects exam and subject(s).
4. Fills required information and uploads documents (if required).
5. Submits registration.
6. Tracks status: `Pending -> Approved/Rejected/Correction Required`.

### B. Correction and Re-submission
If admin asks for correction:
1. Student opens registration details.
2. Edits wrong fields.
3. Re-uploads corrected documents (if needed).
4. Re-submits application.
5. Admin reviews again.

### C. Withdrawal Process
If withdrawal feature is enabled:
1. Student opens registered exam.
2. Clicks **Withdraw Application** before withdrawal deadline.
3. Status changes to withdrawn after confirmation/rules check.

---

## 5) Admit Card and Exam Appearance

### A. How Admit Card Is Generated
Admit card is typically generated only after:
- Registration approved
- Correction window closed (or no correction needed)
- Exam scheduled and published

Admin side steps:
1. Go to **Admit Card Management**.
2. Filter approved candidates.
3. Generate admit cards batch-wise or exam-wise.
4. Publish admit cards.

Student side steps:
1. Open **My Exams / Admit Card**.
2. Download admit card PDF (or print view).
3. Verify exam center, date, shift, roll number, and instructions.

### B. How Exam Appears to Student
On exam day and time:
1. Student logs in and opens **My Exams**.
2. The exam appears as **Active/Start** only in allowed time window.
3. Student clicks **Start Exam**.
4. Questions appear based on configured pattern/rules.
5. Student submits before timer ends.
6. Status becomes submitted/attempted.

---

## 6) Result Declaration Process

### A. Evaluation Flow
1. Objective answers can be auto-evaluated.
2. Subjective answers (if any) are checked by evaluator/admin.
3. Final score is computed (marks, negative marks, grace/rules if configured).

### B. Result Publish Flow
1. Admin reviews score sheets.
2. Locks/finalizes marks.
3. Clicks **Publish Result** for the exam.
4. Students can view result in **Result** section.

### C. Result Visibility for Student
Student can typically see:
- Total marks
- Section-wise marks
- Pass/fail or grade
- Rank/percentile (if enabled)

---

## 7) Timeline and Gap Between Important Dates

Use a clear schedule with non-overlapping phases.

### A. Key Dates
- **Registration Start Date**
- **Registration End Date**
- **Correction Start Date**
- **Correction End Date**
- **Withdrawal End Date**
- **Admit Card Release Date**
- **Exam Date**
- **Result Date**

### B. Recommended Gap Logic
1. Keep correction window immediately after registration closes.
2. Keep withdrawal deadline after correction ends.
3. Release admit card only after final candidate list is ready.
4. Keep a safety gap before exam date for communication.

Example timeline:
- Registration: 01 Jun - 10 Jun
- Correction: 11 Jun - 13 Jun
- Withdrawal: until 14 Jun
- Admit Card Release: 17 Jun
- Exam Date: 20 Jun
- Result Declaration: 27 Jun

This sequence avoids confusion and reduces last-minute errors.

---

## 8) Reminder / Notification Process

### A. Reminder Types
Send reminders for:
- Registration closing soon
- Correction window open/closing
- Withdrawal deadline
- Admit card released
- Exam tomorrow / exam today
- Result published

### B. Reminder Channels
Typical channels:
- In-app notification
- Email
- SMS/WhatsApp (if integrated)

### C. Suggested Reminder Schedule
- T-7 days: Registration reminder
- T-2 days: Registration closing reminder
- T-1 day: Final registration/correction reminder
- Admit card day: Download reminder
- T-1 day before exam: Exam readiness reminder
- Result day: Result published reminder

### D. Admin Action Flow for Reminders
1. Open **Notification/Reminder Management**.
2. Choose audience (all students / approved candidates / specific exam).
3. Select template and schedule.
4. Send immediately or queue by date/time.
5. Check delivery logs and failed recipients.

---

## 9) End-to-End Process Summary

1. Admin creates subjects.
2. Admin builds question bank.
3. Admin creates and publishes exam.
4. Student registers for exam.
5. Admin verifies applications and manages corrections.
6. Student corrects details if required.
7. Withdrawal window is handled (if needed).
8. Admit cards are generated and published.
9. Exam appears to students in exam time window.
10. Exam is attempted and submitted.
11. Evaluation is completed.
12. Result is declared and visible to students.
13. Reminders are sent across all major milestones.
