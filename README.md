# EcoLink AI 🌿
> **AI-Powered Food Rescue & Redistribution Platform**

EcoLink AI connects surplus food donors (restaurants/hotels) with local NGOs and volunteers using real-time routing, AI recommendation matching, and Leaflet interactive tracking.

---

## 🚀 Quick Start Guide

### Prerequisites
* **Node.js 18+ & npm**
* **Neon PostgreSQL** (`DATABASE_URL` configured in `backend/.env`)

---

### 1️⃣ Backend Setup (Node.js / Express + PostgreSQL)

Open a terminal and run the following commands:

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# (Optional) Seed demo users and NGO profile
npm run seed:demo

# Start Node.js Express dev server (or `npm start` for production)
npm run dev
```

* 🌐 **API Base Endpoint**: `http://127.0.0.1:8000`
* 🧪 **Run Backend Tests**: `npm test`

---

### 2️⃣ Frontend Setup (Vite + React + TailwindCSS)

Open a **second** terminal and run:

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies (if running for the first time)
npm install

# Start Vite React development server
npm run dev
```

* 🖥️ **Web Platform App**: `http://localhost:5173`

---

## 🔑 Pre-Configured Demo Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Restaurant** | `demo.restaurant@example.com` | `Password@123` |
| **NGO** | `demo.ngo@example.com` | `Password@123` |
| **Volunteer** | `demo.volunteer@example.com` | `Password@123` |
| **Admin** | `admin@gmail.com` | `Admin@123` |
