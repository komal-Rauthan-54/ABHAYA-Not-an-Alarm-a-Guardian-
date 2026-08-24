# ai-service/main.py
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import numpy as np
import joblib
import os

app = FastAPI(title="ABHAYA AI Triage Engine", version="1.0.0")

# Load ML Model
MODEL_PATH = "triage_model.pkl"
if not os.path.exists(MODEL_PATH):
    raise RuntimeError("Model file not found. Please run train_model.py first.")

model = joblib.load(MODEL_PATH)
SEVERITY_MAP = {0: "LOW", 1: "MEDIUM", 2: "HIGH"}

class TelemetryPayload(BaseModel):
    userId: str
    kinematicJerk: float       # Range 0.0 to 1.0
    acousticRms: float         # Range 0.0 to 1.0
    spatialCrimeRisk: float    # Range 0.0 to 1.0
    isHardwareTrigger: bool    # True: Power Button Press, False: Screen Tap

@app.get("/")
def health_check():
    return {"status": "active", "service": "ABHAYA AI Triage Engine"}

@app.post("/v1/triage/evaluate")
def evaluate_severity(payload: TelemetryPayload):
    try:
        # 1. Feature Vector Formulation
        trigger_code = 1.0 if payload.isHardwareTrigger else 0.0
        feature_vector = np.array([[
            payload.kinematicJerk,
            payload.acousticRms,
            payload.spatialCrimeRisk,
            trigger_code
        ]])

        # 2. Prediction & Confidence
        pred_class = int(model.predict(feature_vector)[0])
        probabilities = model.predict_proba(feature_vector)[0]
        confidence = float(np.max(probabilities))

        severity_label = SEVERITY_MAP[pred_class]

        return {
            "status": "success",
            "userId": payload.userId,
            "severity": severity_label,
            "confidence": round(confidence, 3),
            "telemetryBreakdown": {
                "kinematicJerk": payload.kinematicJerk,
                "acousticRms": payload.acousticRms,
                "spatialCrimeRisk": payload.spatialCrimeRisk,
                "triggerPriority": "HARDWARE_RAPID_PRESS" if payload.isHardwareTrigger else "IN_APP_TOUCH"
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))