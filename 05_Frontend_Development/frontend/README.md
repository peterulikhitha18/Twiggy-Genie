# Twiggy Genie — Genie AI Web Application

Next.js (App Router) + React + TypeScript + Tailwind CSS + `shadcn/ui` frontend for **Twiggy Genie** (India AI Open Round 2).

## Design System
- **Canvas:** Warm cream (`#FBF8F3`)
- **Surfaces:** Crisp white (`#FFFFFF`) with light beige borders (`#E8DFD1`)
- **Primary Accent:** Soft orange (`#F97316` / `#EA580C`)
- **Typography:** `Plus Jakarta Sans`, `Inter`, and `JetBrains Mono` (`tabular-nums` for prices/ETAs)

## Local Setup
```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

## Verification
```powershell
npx tsc --noEmit
npm run build
```
