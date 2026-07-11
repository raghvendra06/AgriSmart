import os
import sys
import numpy as np
import pandas as pd
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers
from tensorflow.keras.callbacks import ModelCheckpoint, EarlyStopping
import matplotlib.pyplot as plt

print('Starting soil model training')

# Resolve paths relative to this script's location
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = SCRIPT_DIR

root_dir = os.path.join(PROJECT_ROOT, 'dataset', 'CyAUG-Dataset')
image_size = (128, 128)
batch_size = 32
seed = 42

train_ds = keras.utils.image_dataset_from_directory(
    root_dir,
    labels='inferred',
    label_mode='int',
    validation_split=0.2,
    subset='training',
    seed=seed,
    image_size=image_size,
    batch_size=batch_size,
    shuffle=True
)
val_ds = keras.utils.image_dataset_from_directory(
    root_dir,
    labels='inferred',
    label_mode='int',
    validation_split=0.2,
    subset='validation',
    seed=seed,
    image_size=image_size,
    batch_size=batch_size,
    shuffle=True
)

class_names = train_ds.class_names
num_classes = len(class_names)
print('Found classes:', class_names)
print('Training batches:', tf.data.experimental.cardinality(train_ds).numpy())
print('Validation batches:', tf.data.experimental.cardinality(val_ds).numpy())

augmentation = keras.Sequential([
    layers.RandomFlip('horizontal'),
    layers.RandomRotation(0.1),
    layers.RandomZoom(0.1),
])

train_ds = train_ds.map(lambda x, y: (augmentation(x, training=True), y), num_parallel_calls=tf.data.AUTOTUNE)
train_ds = train_ds.prefetch(tf.data.AUTOTUNE)
val_ds = val_ds.prefetch(tf.data.AUTOTUNE)

label_counts = np.zeros(num_classes, dtype='int')
for images, labels in train_ds.unbatch().batch(256):
    for label in labels.numpy():
        label_counts[label] += 1
class_weights = {i: np.sum(label_counts) / (num_classes * count) for i, count in enumerate(label_counts)}
print('Class counts:', label_counts.tolist())
print('Class weights:', class_weights)

model = keras.Sequential([
    keras.Input(shape=(*image_size, 3)),
    layers.Rescaling(1.0 / 255),
    layers.Conv2D(32, 3, activation='relu', padding='same'),
    layers.BatchNormalization(),
    layers.MaxPooling2D(),
    layers.Conv2D(64, 3, activation='relu', padding='same'),
    layers.BatchNormalization(),
    layers.MaxPooling2D(),
    layers.Conv2D(128, 3, activation='relu', padding='same'),
    layers.BatchNormalization(),
    layers.MaxPooling2D(),
    layers.Conv2D(256, 3, activation='relu', padding='same'),
    layers.BatchNormalization(),
    layers.MaxPooling2D(),
    layers.Flatten(),
    layers.Dense(256, activation='relu'),
    layers.Dropout(0.5),
    layers.Dense(num_classes, activation='softmax')
])
model.compile(optimizer='adam', loss='sparse_categorical_crossentropy', metrics=['accuracy'])
model.summary()

model_dir = os.path.join(PROJECT_ROOT, 'soil_model')
os.makedirs(model_dir, exist_ok=True)
model_path = os.path.join(model_dir, 'soil_classifier.h5')
checkpoint_path = os.path.join(model_dir, 'soil_classifier_best.h5')

callbacks = [
    ModelCheckpoint(checkpoint_path, monitor='val_accuracy', save_best_only=True, verbose=1),
    EarlyStopping(monitor='val_accuracy', patience=5, restore_best_weights=True, verbose=1)
]

history = model.fit(
    train_ds,
    validation_data=val_ds,
    epochs=25,
    class_weight=class_weights,
    callbacks=callbacks
)

print('Training complete')
val_loss, val_accuracy = model.evaluate(val_ds)
print(f'Validation accuracy: {val_accuracy:.4f}')

print('Saving model and class mapping')
model.save(model_path)
np.save(os.path.join(model_dir, 'soil_classes.npy'), np.array(class_names, dtype=object))

csv_path = os.path.join(PROJECT_ROOT, 'Crop_Data.csv')
crop_df = pd.read_csv(csv_path)
soil_mapping = {
    'Alluvial Soil': 'Alluvial_Soil',
    'Black Soil': 'Black_Soil',
    'Laterile Soil': 'Laterite_Soil',
    'Red/Yellow Soil': 'Red_Soil'
}
recommendation_map = {soil: [] for soil in soil_mapping.values()}
for _, row in crop_df.iterrows():
    soil_type = row.get('Soil Type', '').strip()
    if soil_type in soil_mapping:
        archive_soil = soil_mapping[soil_type]
        crop = row.get('Crop', '').strip()
        if crop and crop not in recommendation_map[archive_soil]:
            recommendation_map[archive_soil].append(crop)
for soil in recommendation_map:
    recommendation_map[soil] = recommendation_map[soil][:5]
np.save(os.path.join(model_dir, 'recommendation_map.npy'), recommendation_map)

print('Saved model to', model_path)
print('Saved soil classes to', os.path.join(model_dir, 'soil_classes.npy'))
print('Saved recommendation map to', os.path.join(model_dir, 'recommendation_map.npy'))
