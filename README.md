# ABHAYA-Not-an-Alarm-a-Guardian-
"Agentic AI System for Women's Safety and Justice Accountability"
"We don't just claim to stop crime — we strengthen the broken system that currently fails survivors: prevention, evidence, and accountability."

## 📌 Problem Statement

India records over 31,000+ rape cases annually (NCRB), yet only 12% result in conviction — one of the lowest rates in South Asia. The core issue isn't just that crime happens — it's that the system fails survivors at every stage after:

- 45% of survivors never report an incident, fearing they won't be believed
- FIR registration is routinely delayed or refused — in the 2024 Kolkata doctor case, it took ~14 hours to register an FIR
- In the 2019 Hyderabad Veterinarian case, police delayed action citing "jurisdiction" — the victim was raped and murdered the same night
- Existing safety apps (112 India, Himmat Plus, Raksha, MySafetipin) only offer reactive, single-alert automation — no follow-up, no evidence accountability, no legal support

## 💡 Our Solution

ABHAYA is a 3-layer agentic AI system — not a simple alarm app, but an autonomous system that thinks, escalates, and stays accountable through the entire incident timeline.

### Layer 1 — Prevention
- Silent SOS trigger (power-button pattern / voice codeword)
- ML-based risk scoring for safer route suggestions

### Layer 2 — In-the-Moment Agentic Response
- Triage Agent — scores incident severity using a self-trained ML model (time, location history, movement pattern)
- Escalation Agent — autonomously decides who to alert and when; escalates to NGOs/police/One Stop Centres if no response
- Real-time location + evidence recording begins in parallel

### Layer 3 — Post-Incident Accountability
- Tamper-proof evidence via SHA-256 hashing and timestamping
- Legal-RAG Agent — retrieves relevant BNS/IPC sections from a vector database and generates an assisted FIR draft
- Integration with government One Stop Centres (Sakhi Centres)

## 🎯 What Makes This Different

| Existing Apps | ABHAYA |
|---|---|
| Single alert, no follow-up | Autonomous multi-agent escalation |
| No post-incident support | Evidence lock + FIR draft + legal guidance |
| Fixed if-else rules | True agentic decision-making (LangGraph) |
| Static safety scores | Dynamic ML-based risk prediction |

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React.js, Tailwind CSS |
| Backend | Node.js, Express.js |
| AI/ML Service | Python, FastAPI |
| Agent Orchestration | LangGraph |
| Vector DB (RAG) | ChromaDB |
| ML Models | scikit-learn |
| Database | MongoDB |
| Real-time | Socket.io |
| SMS/Alerts | Twilio |
| Maps | Google Maps API |
| Hosting | Render / Vercel, MongoDB Atlas |

> Note: LLM APIs (Gemini) are used only for reasoning, decision-routing, and text generation (legal drafts, escalation logic) — never for prediction/classification. Risk scoring and severity classification are handled by independently trained ML models.

## 👥 Team
- Komal Rauthan — Team Lead

## 📅 Project Status
🚧 In Development — Major Project

## 📂 Repository Structure

ABHAYA/
├── frontend/ # React application
├── backend/ # Node.js + Express APIs
├── ai-service/ # Python — LangGraph agents, RAG, ML models
├── docs/ # Architecture diagrams, research, proposal
└── README.md

## ⚖️ Scope & Limitations

This system is designed for teenage girls and adult women who can access and operate a smartphone. It does not currently address scenarios involving young children or elderly individuals without phone access — this is acknowledged as a future scope area requiring a guardian-linked or wearable-based extension. Similarly, if a device is destroyed before evidence transmission completes, tracking is limited to the last transmitted data — a constraint shared by all existing safety solutions.

## 📜 License

This project is licensed under the MIT License — see the LICENSE file for details.