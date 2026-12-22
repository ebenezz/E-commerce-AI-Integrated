# ShopAI — AI-Integrated Multi-Vendor E-Commerce MVP

A full-stack multi-vendor marketplace MVP with **2 custom-trained ML models**, **Google Gemini AI integration** (with offline demo fallbacks), **Stripe Checkout (Test Mode)**, **Buyer–Seller Chat**, and **Seller & Admin Dashboards**.

## Tech Stack
- **Frontend:** Next.js 16 (App Router, TypeScript, Tailwind CSS)
- **Backend:** Python FastAPI + SQLAlchemy + SQLite
- **Custom ML Models (`scikit-learn`):**
  1. `TF-IDF + Cosine Similarity` — Smart semantic search, Similar Products, and Personalized Recommendations
  2. `RandomForestRegressor` — Seller Price Suggestion
- **AI API:** Google Gemini (`gemini-2.5-flash` via `google-genai`) for Shopping Assistant, Listing Copy Helper, Auto-Translation, and Admin Insights
- **Payments:** Stripe Checkout (Test Mode) with automatic demo-mode fallback when `STRIPE_SECRET_KEY` is empty

## Quick Start

### 1. Backend
```bash
cd backend
cp .env.example .env   # Optional: add STRIPE_SECRET_KEY and GEMINI_API_KEY
.venv/bin/python -m app.db.seed
.venv/bin/uvicorn app.main:app --reload
```
Backend runs at `http://localhost:8000` (API docs at `http://localhost:8000/docs`).

### 2. Frontend
```bash
cd frontend
npm run dev
```
Frontend runs at `http://localhost:3000`.

## Demo Accounts (1-Click Sign-In on `/login`)
- **Buyer:** `buyer1@shopai.com` / `buyer123`
- **Seller:** `seller1@shopai.com` / `seller123`
- **Admin:** `admin@shopai.com` / `admin123`
