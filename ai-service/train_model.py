import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score
import joblib

np.random.seed(42)

# Generate 300 realistic multimodal sensor samples across 3 severity classes:
# Features: [Kinematic_Jerk (0-1), Acoustic_RMS (0-1), Spatial_Crime_Risk (0-1), Trigger_Type (0: In-App, 1: Hardware Press)]

# Class 0: LOW (Normal walking/commute, low ambient noise, safe zone, accidental/in-app tap)
low_samples = np.column_stack([
    np.random.uniform(0.05, 0.35, 100),
    np.random.uniform(0.10, 0.40, 100),
    np.random.uniform(0.05, 0.45, 100),
    np.random.choice([0, 1], size=100, p=[0.9, 0.1])
])

# Class 1: MEDIUM (Sudden running/brisk movement, moderate noise or high-risk zone)
med_samples = np.column_stack([
    np.random.uniform(0.35, 0.70, 100),
    np.random.uniform(0.40, 0.75, 100),
    np.random.uniform(0.40, 0.80, 100),
    np.random.choice([0, 1], size=100, p=[0.6, 0.4])
])

# Class 2: HIGH (Violent jerk/fall, high distress scream/noise, high-risk zone or hardware panic press)
high_samples = np.column_stack([
    np.random.uniform(0.68, 1.00, 100),
    np.random.uniform(0.70, 1.00, 100),
    np.random.uniform(0.50, 1.00, 100),
    np.random.choice([0, 1], size=100, p=[0.25, 0.75])
])

X = np.vstack([low_samples, med_samples, high_samples])
y = np.array([0]*100 + [1]*100 + [2]*100)

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

clf = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42)
clf.fit(X_train, y_train)

acc = accuracy_score(y_test, clf.predict(X_test))
joblib.dump(clf, "triage_model.pkl")

print(f"Dataset Size: {len(X)} samples (100 LOW, 100 MEDIUM, 100 HIGH)")
print(f"Validation Accuracy: {acc * 100:.2f}%")
print("Triage Model Successfully Trained & Saved as 'triage_model.pkl'!")