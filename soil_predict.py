import json
import os
import sys

import numpy as np

os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3'

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = SCRIPT_DIR

MODEL_DIR = os.path.join(PROJECT_ROOT, 'soil_model')
BEST_MODEL = os.path.join(MODEL_DIR, 'soil_classifier_best.h5')
DEFAULT_MODEL = os.path.join(MODEL_DIR, 'soil_classifier.h5')
CLASSES_PATH = os.path.join(MODEL_DIR, 'soil_classes.npy')
RECOMMEND_PATH = os.path.join(MODEL_DIR, 'recommendation_map.npy')
DATASET_DIR = os.path.join(PROJECT_ROOT, 'dataset', 'CyAUG-Dataset')

DEFAULT_SOIL_CLASSES = np.array([
    'Alluvial_Soil',
    'Arid_Soil',
    'Black_Soil',
    'Laterite_Soil',
    'Mountain_Soil',
    'Red_Soil',
    'Yellow_Soil',
])

DEFAULT_RECOMMENDATIONS = {
    'Alluvial_Soil': ['Onion', 'Rice', 'Wheat', 'Groundnut', 'Potato'],
    'Arid_Soil': ['Millet', 'Mustard', 'Sesame', 'Groundnut', 'Gram'],
    'Black_Soil': ['Cotton(lint)', 'Rice', 'Sugarcane', 'Wheat', 'Banana'],
    'Laterite_Soil': ['Potato', 'Sugarcane', 'Ragi', 'Banana', 'Groundnut'],
    'Mountain_Soil': ['Tea', 'Maize', 'Barley', 'Potato', 'Apple'],
    'Red_Soil': ['Groundnut', 'Ragi', 'Sugarcane', 'Wheat', 'Onion'],
    'Yellow_Soil': ['Pulses', 'Maize', 'Groundnut', 'Millet', 'Oilseeds'],
}

IMAGE_EXTENSIONS = ('.png', '.jpg', '.jpeg', '.webp', '.bmp')


def load_metadata():
    soil_classes = DEFAULT_SOIL_CLASSES
    recommendation_map = DEFAULT_RECOMMENDATIONS

    if os.path.exists(CLASSES_PATH):
        soil_classes = np.load(CLASSES_PATH, allow_pickle=True)

    if os.path.exists(RECOMMEND_PATH):
        loaded_map = np.load(RECOMMEND_PATH, allow_pickle=True).item()
        recommendation_map = {**DEFAULT_RECOMMENDATIONS, **loaded_map}

    return soil_classes, recommendation_map


def format_soil_name(soil_type_raw):
    return str(soil_type_raw).replace('_', ' ').title()


def confidence_level(confidence):
    if confidence >= 80.0:
        return 'high'
    if confidence >= 60.0:
        return 'medium'
    return 'low'


def make_response(soil_type_raw, confidence, recommendation_map, model_source):
    soil_key = str(soil_type_raw)
    recommendations = recommendation_map.get(soil_key, DEFAULT_RECOMMENDATIONS.get(soil_key, []))

    return {
        'success': True,
        'soil_type': format_soil_name(soil_key),
        'confidence': round(float(confidence), 2),
        'recommendations': recommendations,
        'confidence_level': confidence_level(float(confidence)),
        'model_source': model_source,
    }


def load_tensorflow_model():
    try:
        from tensorflow.keras.models import load_model
    except Exception as exc:
        print(f'TensorFlow unavailable, using visual fallback classifier: {exc}', file=sys.stderr)
        return None, None

    for model_path in (BEST_MODEL, DEFAULT_MODEL):
        if not os.path.exists(model_path):
            continue
        try:
            return load_model(model_path), model_path
        except Exception as exc:
            print(f'Warning: failed to load model {model_path}: {exc}', file=sys.stderr)

    return None, None


def predict_with_tensorflow(model, image_path, soil_classes, recommendation_map):
    from tensorflow.keras.preprocessing import image

    img = image.load_img(image_path, target_size=(128, 128))
    img_array = image.img_to_array(img)
    img_array = np.expand_dims(img_array, axis=0)

    preds = model.predict(img_array, verbose=0)[0]
    top_index = int(np.argmax(preds))
    confidence = float(preds[top_index]) * 100
    soil_type_raw = soil_classes[top_index]

    return make_response(soil_type_raw, confidence, recommendation_map, 'tensorflow_h5')


def load_pil_image(image_path, size=(96, 96)):
    from PIL import Image

    with Image.open(image_path) as img:
        img = img.convert('RGB').resize(size)
        return np.asarray(img).astype(np.float32) / 255.0


def extract_visual_features(image_path):
    arr = load_pil_image(image_path)
    mean_rgb = arr.mean(axis=(0, 1))
    std_rgb = arr.std(axis=(0, 1))

    gray = arr.mean(axis=2)
    texture_x = np.abs(np.diff(gray, axis=1)).mean()
    texture_y = np.abs(np.diff(gray, axis=0)).mean()
    brightness = gray.mean()
    contrast = gray.std()

    red_green = mean_rgb[0] - mean_rgb[1]
    red_blue = mean_rgb[0] - mean_rgb[2]
    green_blue = mean_rgb[1] - mean_rgb[2]

    return np.array([
        *mean_rgb,
        *std_rgb,
        brightness,
        contrast,
        texture_x,
        texture_y,
        red_green,
        red_blue,
        green_blue,
    ], dtype=np.float32)


def list_sample_images(folder, limit=48):
    files = [
        os.path.join(folder, fname)
        for fname in sorted(os.listdir(folder))
        if fname.lower().endswith(IMAGE_EXTENSIONS)
    ]

    if len(files) <= limit:
        return files

    indices = np.linspace(0, len(files) - 1, limit, dtype=int)
    return [files[i] for i in indices]


def build_dataset_centroids(soil_classes):
    centroids = []
    centroid_labels = []

    for soil_type in soil_classes:
        soil_key = str(soil_type)
        folder = os.path.join(DATASET_DIR, soil_key)
        if not os.path.isdir(folder):
            continue

        features = []
        for image_path in list_sample_images(folder):
            try:
                features.append(extract_visual_features(image_path))
            except Exception:
                continue

        if features:
            centroids.append(np.mean(features, axis=0))
            centroid_labels.append(soil_key)

    return centroid_labels, np.asarray(centroids, dtype=np.float32)


def predict_with_rules(feature, soil_classes):
    mean_r, mean_g, mean_b = feature[:3]
    brightness = feature[6]
    contrast = feature[7]
    red_green = feature[10]
    red_blue = feature[11]
    green_blue = feature[12]

    scores = {str(label): 0.0 for label in soil_classes}
    scores['Black_Soil'] = (1.0 - brightness) * 2.4 + contrast * 0.8
    scores['Red_Soil'] = max(red_green, 0) * 1.6 + max(red_blue, 0) * 1.7 + mean_r
    scores['Yellow_Soil'] = max(mean_r + mean_g - mean_b, 0) + max(green_blue, 0)
    scores['Arid_Soil'] = brightness * 1.4 + (1.0 - contrast) * 0.6
    scores['Laterite_Soil'] = max(red_blue, 0) * 1.4 + contrast
    scores['Mountain_Soil'] = (1.0 - abs(mean_r - mean_g) - abs(mean_g - mean_b)) + contrast
    scores['Alluvial_Soil'] = (1.0 - abs(mean_r - mean_g)) + (1.0 - abs(mean_g - mean_b)) + brightness

    ordered = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    top_score = ordered[0][1]
    second_score = ordered[1][1] if len(ordered) > 1 else 0.0
    confidence = 55.0 + min(max(top_score - second_score, 0.0), 1.0) * 35.0

    return ordered[0][0], confidence


def predict_with_visual_fallback(image_path, soil_classes, recommendation_map):
    try:
        target = extract_visual_features(image_path)
        labels, centroids = build_dataset_centroids(soil_classes)
    except Exception as exc:
        return {'success': False, 'message': f'Visual fallback failed: {exc}'}

    if len(centroids) == 0:
        soil_type_raw, confidence = predict_with_rules(target, soil_classes)
        return make_response(soil_type_raw, confidence, recommendation_map, 'visual_rules')

    all_features = np.vstack([centroids, target])
    scale = np.std(all_features, axis=0)
    scale[scale == 0] = 1.0
    normalized_centroids = (centroids - all_features.mean(axis=0)) / scale
    normalized_target = (target - all_features.mean(axis=0)) / scale

    distances = np.linalg.norm(normalized_centroids - normalized_target, axis=1)
    order = np.argsort(distances)
    best = int(order[0])
    second = int(order[1]) if len(order) > 1 else best

    best_similarity = 1.0 / (1.0 + float(distances[best]))
    second_similarity = 1.0 / (1.0 + float(distances[second]))
    margin = max(best_similarity - second_similarity, 0.0)
    confidence = 60.0 + min(margin * 120.0, 32.0)

    return make_response(labels[best], confidence, recommendation_map, 'visual_dataset_fallback')


def predict_soil(image_path):
    try:
        soil_classes, recommendation_map = load_metadata()
        model, _ = load_tensorflow_model()

        if model is not None:
            return json.dumps(predict_with_tensorflow(model, image_path, soil_classes, recommendation_map))

        return json.dumps(predict_with_visual_fallback(image_path, soil_classes, recommendation_map))
    except Exception as exc:
        return json.dumps({'success': False, 'message': str(exc)})


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print(json.dumps({'success': False, 'message': 'Usage: python soil_predict.py <image_path>'}))
        sys.exit(1)

    print(predict_soil(sys.argv[1]))
