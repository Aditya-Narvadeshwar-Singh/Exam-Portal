This guide will walk you through the simple steps to get your **Examination Portal** up and running on your computer. Before you start, please ensure you have already completed the setup in the **"Guide to create .env"** and the **"Prerequisites Software Required"** files.

---

## 🛠️ Step 1: Prepare the Database

Think of the database as the digital filing cabinet where all exam questions and student records are stored.

1. **Open MySQL Workbench:** This is the software that manages your data.
2. **Create the Storage Space:** Copy the simple command below, paste it into the query window, and click the **Lightning Bolt (Execute)** icon:
```sql
CREATE DATABASE exam;

```



This creates a blank space named "exam" for the portal to use.



---

## 🖥️ Step 2: Start the Frontend (The User Interface)

The "Frontend" is the part of the website that students and admins actually see and click on.

1. **Open VS Code:** Open your project folder in the VS Code editor.
2. **Open Terminal 1:** Go to the top menu, click **Terminal**, then **New Terminal**.
3. **Type these commands** one by one and press Enter:
```bash
cd frontend
npm i
npm run dev

```


* `cd frontend`: Moves your focus into the frontend folder.
* `npm i`: Downloads the necessary parts to make the website look good.
* `npm run dev`: Turns on the website so you can view it in your browser.



---

## ⚙️ Step 3: Start the Backend (The Brain)

The "Backend" is the invisible engine that processes AI questions, checks answers, and sends emails.

1. **Open Terminal 2:** In VS Code, click the **"+"** icon in the terminal area to open a second tab.
2. **Type these commands** and press Enter:
```bash
cd backend
npm i
npm run dev

```


* `cd backend`: Moves your focus into the backend folder.
* `npm i`: Installs the tools needed for the "brain" to function.
* `npm run dev`: Starts the engine so the portal can actually "think".



---

## ✅ Final Check

Once both terminals are running without errors:

* Open your web browser (Chrome or Edge).
* Type **`http://localhost:5173`** (or the link shown in Terminal 1) to see your portal live! 



**Note:** Always keep both terminals open while using the portal. If you close them, the website will stop working.