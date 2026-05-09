---

# 🎓 Design of Examination Portal with AI-Powered Question Banks

An advanced, end-to-end online examination ecosystem designed to automate the entire academic lifecycle—from student registration and proctored testing to AI-assisted evaluation and digital marksheet generation.

---

## 🚀 Key Features

### 🛡️ **Security & Proctoring**

* **Window Lock & Tab Detection:** Prevents cheating by monitoring browser focus and auto-submitting after repeated violations.
* **Secure Entrance Logic:** Strict temporal governance ensuring exams are only accessible within predefined time windows.

### 🤖 **AI-Driven Intelligence**

* **Hybrid Question Sourcing:** If the database (51+ questions) falls short of the required count, the system automatically uses **Gemini/OpenAI APIs** to generate contextually relevant questions on-the-fly.
* **Automated Evaluation:** Subjective answers are evaluated by AI based on context and keywords, with an "Admin Audit" flow for human-in-the-loop verification.

### 📊 **Administrative Power**

* **Dynamic Weightage Balancer:** Automatically distributes marks across questions based on a $1:2:3$ (Easy:Medium:Hard) difficulty ratio to ensure a balanced 100% total.
* **Granular Audit System:** Admin can verify or override scores for specific students or bulk-approve AI-generated results to save time.
* **Real-time Analytics:** KPI cards and performance charts showing pass percentages, toppers, and average scores.

### 📄 **Student Experience**

* **One-Time Registration (OTR):** Secure profile management with automated document audit (photo/signature).
* **Official Marksheets:** Generation of professional, tamper-proof PDF marksheets including AI feedback and credibility scores (violations/tab-switches).

---

## 🛠️ Tech Stack

| Component | Technology |
| --- | --- |
| **Frontend** | React.js (Hooks, Context API), Tailwind CSS |
| **Backend** | Node.js, Express.js |
| **Database** | MySQL / PostgreSQL with Sequelize ORM |
| **AI Engine** | Google Gemini API / OpenAI API |
| **Utilities** | Nodemailer (Auto-mailing), Puppeteer/PDFKit (Marksheets) |

---

## 🏗️ System Architecture

1. **Question Sourcing:** DB Query → If Insufficient → AI API Call → Merge & Save.
2. **Weightage Logic:** Total Marks / $\sum(\text{Difficulty Units}) \rightarrow$ Individual Max Marks.
3. **Submission Flow:** Answer Capture → Deterministic Match (MCQ) / Semantic Match (AI) → Admin Audit → Result Live.

---

## ⚙️ Installation & Setup

1. **Clone the repository**
```bash
git clone https://github.com/your-username/exam-portal-ai.git

```


2. **Environment Configuration**
Create a `.env` file in the backend root:
```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASS=password
AI_API_KEY=your_api_key_here
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

```


3. **Install Dependencies**
```bash
# For Backend
cd backend && npm install

# For Frontend
cd ../frontend && npm install

```


4. **Run Application**
```bash
# Run both using concurrently or separately
npm start

```



---

## 🤝 Project Team (JUET)

* **Developer:** Aditya
* **Team Members:** Aryan, Aman
* **Supervisor:** Mr. Navaljeet Singh Arora
* **Sub-Supervisor:** Dr. Ravi Kumar

---

*Developed as a Major Project for the 8th Semester at Jaypee University of Engineering and Technology (JUET).*