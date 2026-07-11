import os
import sys
import numpy as np
from collections import Counter
from tensorflow.keras.models import load_model
from tensorflow.keras.preprocessing import image

# Resolve paths relative to this script's location
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = SCRIPT_DIR

root = os.path.join(PROJECT_ROOT, 'dataset', 'CyAUG-Dataset')
model_dir = os.path.join(PROJECT_ROOT, 'soil_model')
model = load_model(os.path.join(model_dir, 'soil_classifier.h5'))
soil_classes = np.load(os.path.join(model_dir, 'soil_classes.npy'), allow_pickle=True)
true_labels = []
pred_labels = []
count = 0
for soil_type in sorted(os.listdir(root)):
    folder = os.path.join(root, soil_type)
    if not os.path.isdir(folder):
        continue
    for fname in sorted(os.listdir(folder)):
        if not fname.lower().endswith(('.png', '.jpg', '.jpeg')):
            continue
        path = os.path.join(folder, fname)
        img = image.load_img(path, target_size=(128, 128))
        arr = image.img_to_array(img)
        arr = np.expand_dims(arr, axis=0)
        p = model.predict(arr, verbose=0)[0]
        pred_labels.append(soil_classes[np.argmax(p)])
        true_labels.append(soil_type)
        count += 1
        if count % 1000 == 0:
            print('processed', count)

correct = sum(t == p for t, p in zip(true_labels, pred_labels))
print('accuracy', correct / len(true_labels), 'total', len(true_labels))
print('pred top', Counter(pred_labels).most_common(10))
for soil_type in sorted(set(true_labels)):
    tot = sum(1 for t in true_labels if t == soil_type)
    corr = sum(1 for t, p in zip(true_labels, pred_labels) if t == soil_type and t == p)
    print(soil_type, corr, tot, corr / tot)
