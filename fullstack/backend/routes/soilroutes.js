import express from 'express';
import { saveSoilAnalysis, getMySoilScans, getSoilScanById, predictSoilType } from '../controllers/soilcontroller.js';
import { protect, isFarmer } from '../middleware/authmiddleware.js';

const router = express.Router();

router.post('/', protect, isFarmer, saveSoilAnalysis);
router.get('/', protect, isFarmer, getMySoilScans);
router.get('/:analysisId', protect, isFarmer, getSoilScanById);
router.post('/predict', express.raw({ type: 'application/octet-stream', limit: '10mb' }), predictSoilType);

export default router;
