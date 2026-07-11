import os
import sys
import csv

# Resolve paths relative to this script's location
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = SCRIPT_DIR

root = os.path.join(PROJECT_ROOT, 'dataset', 'CyAUG-Dataset')
for d in sorted(os.listdir(root)):
    p = os.path.join(root, d)
    if os.path.isdir(p):
        print(d, len([f for f in os.listdir(p) if os.path.isfile(os.path.join(p, f))]))
print('---- CSV ----')
csv_path = os.path.join(PROJECT_ROOT, 'Crop_Data.csv')
with open(csv_path, 'r', encoding='utf-8') as f:
    reader = csv.reader(f)
    rows = list(reader)
    print('rows', len(rows))
    for row in rows[:5]:
        print(row)
