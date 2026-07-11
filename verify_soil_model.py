import os
import sys
import numpy as np
from tensorflow.keras.models import load_model
from tensorflow.keras.preprocessing import image
from collections import Counter, defaultdict

# Resolve paths relative to this script's location
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = SCRIPT_DIR

root = os.path.join(PROJECT_ROOT, 'dataset', 'CyAUG-Dataset')
classes = sorted([d for d in os.listdir(root) if os.path.isdir(os.path.join(root, d))])
print('classes', classes)
counts = {soil_type: len([f for f in os.listdir(os.path.join(root, soil_type)) if f.lower().endswith(('.png','.jpg','.jpeg'))]) for soil_type in classes}
print('counts', counts)

all_paths = []
all_labels = []
for soil_type in classes:
    folder = os.path.join(root, soil_type)
    for fname in sorted(os.listdir(folder)):
        if fname.lower().endswith(('.png','.jpg','.jpeg')):
            all_paths.append(os.path.join(folder, fname))
            all_labels.append(soil_type)
print('total images', len(all_paths))

model_dir = os.path.join(PROJECT_ROOT, 'soil_model')
best_model_path = os.path.join(model_dir, 'soil_classifier_best.h5')
model_path = best_model_path if os.path.exists(best_model_path) else os.path.join(model_dir, 'soil_classifier.h5')
print('loading model', model_path)
model = load_model(model_path)
soil_classes = np.load(os.path.join(model_dir, 'soil_classes.npy'), allow_pickle=True)
print('soil_classes', soil_classes)

preds = []
for idx, path in enumerate(all_paths):
    img = image.load_img(path, target_size=(128, 128))
    arr = image.img_to_array(img)
    arr = np.expand_dims(arr, axis=0)
    p = model.predict(arr, verbose=0)[0]
    preds.append(soil_classes[np.argmax(p)])
    if idx % 1000 == 0 and idx > 0:
        print('processed', idx)

correct = sum(1 for t, p in zip(all_labels, preds) if t == p)
print('accuracy full dataset', correct / len(all_labels))
for cls in classes:
    cls_total = sum(1 for t in all_labels if t == cls)
    cls_correct = sum(1 for t, p in zip(all_labels, preds) if t == cls and t == p)
    print(cls, cls_correct, '/', cls_total, 'acc', cls_correct / cls_total if cls_total else 0)

wrong = defaultdict(Counter)
for t, p in zip(all_labels, preds):
    if t != p:
        wrong[t][p] += 1
for t, c in wrong.items():
    print('mis', t, c.most_common(3))
