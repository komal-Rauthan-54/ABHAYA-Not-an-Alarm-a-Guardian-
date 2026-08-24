import numpy as np
from sklearn.ensemble import RandomForestClassifier
import joblib

# Training Data Matrix:
# Features: [Kinematic_Jerk (0-1), Acoustic_RMS (0-1), Spatial_Crime_Risk (0-1), Trigger_Type (0: In-App, 1: Hardware Press)]
X_train = np.array([
    [0.10, 0.15, 0.20, 0],
    [0.20, 0.25, 0.30, 0],
    [0.45, 0.60, 0.50, 0],
    [0.55, 0.40, 0.70, 0],
    [0.85, 0.90, 0.80, 1],
    [0.90, 0.85, 0.30, 1],
    [0.75, 0.80, 0.90, 1],
    [0.30, 0.95, 0.70, 1]
])

# Labels: 0 = LOW, 1 = MEDIUM, 2 = HIGH
y_train = np.array([0, 0, 1, 1, 2, 2, 2, 2])

# Train Random Forest Model
clf = RandomForestClassifier(n_estimators=100, random_state=42)
clf.fit(X_train, y_train)

# Save Model
joblib.dump(clf, "triage_model.pkl")
print("Triage Model Successfully Created & Saved as 'triage_model.pkl'!")