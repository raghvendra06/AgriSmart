import db from '../db_connection.js';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { BACKEND_DIR, PROJECT_ROOT } from '../config/env.js';
import { addFallbackSoilScan, getFallbackSoilScans, isDevFallbackEnabled } from '../utils/devFallback.js';

const getPythonExecutable = () => {
    if (process.env.SOIL_PYTHON_PATH) return process.env.SOIL_PYTHON_PATH;

    const candidates = [
        process.platform === 'win32' ? path.join(PROJECT_ROOT, '.venv', 'Scripts', 'python.exe') : null,
        path.join(PROJECT_ROOT, '.venv', 'bin', 'python'),
        'python3',
        'python',
    ].filter(Boolean);

    return candidates.find(candidate => !path.isAbsolute(candidate) || fs.existsSync(candidate)) || 'python3';
};

export const saveSoilAnalysis = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { soil_type, confidence, recommendations, image_url } = req.body;

        if (!soil_type) {
            return res.status(400).json({ success: false, message: 'soil_type is required' });
        }

        const validSoilTypes = ['Alluvial Soil', 'Arid Soil', 'Black Soil', 'Laterite Soil', 'Mountain Soil', 'Red Soil', 'Yellow Soil'];
        if (!validSoilTypes.includes(soil_type)) {
            return res.status(400).json({ success: false, message: `soil_type must be one of: ${validSoilTypes.join(', ')}` });
        }

        const recommendationsJson = recommendations ? JSON.stringify(recommendations) : null;

        const [result] = await db.query(
            'INSERT INTO soil_analysis (farmer_id, soil_type, confidence, recommendations, image_url) VALUES (?,?,?,?,?)',
            [farmerId, soil_type, confidence || null, recommendationsJson, image_url || null]
        );

        res.status(201).json({ success: true, message: 'Soil analysis saved', analysisId: result.insertId });
    } catch (error) {
        console.error('Save soil analysis error:', error);
        if (isDevFallbackEnabled()) {
            const row = addFallbackSoilScan(req.user.user_id, req.body);
            return res.status(201).json({ success: true, message: 'Soil analysis saved in development fallback', analysisId: row.analysis_id, fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to save soil analysis' });
    }
};

export const getMySoilScans = async (req, res) => {
    try {
        const farmerId = req.user.user_id;

        const [scans] = await db.query(
            'SELECT analysis_id, soil_type, confidence, recommendations, image_url, created_at FROM soil_analysis WHERE farmer_id = ? ORDER BY created_at DESC',
            [farmerId]
        );

        const formatted = scans.map(scan => {
            if (scan.recommendations && typeof scan.recommendations === 'string') {
                try { scan.recommendations = JSON.parse(scan.recommendations); } catch { scan.recommendations = []; }
            }
            return scan;
        });

        res.status(200).json({ success: true, data: formatted });
    } catch (error) {
        console.error('Get soil scans error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({ success: true, data: getFallbackSoilScans(req.user.user_id), fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to get soil scans' });
    }
};

export const getSoilScanById = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { analysisId } = req.params;

        const [scans] = await db.query(
            'SELECT * FROM soil_analysis WHERE analysis_id = ? AND farmer_id = ?',
            [analysisId, farmerId]
        );

        if (scans.length === 0) {
            return res.status(404).json({ success: false, message: 'Soil scan not found' });
        }

        const scan = scans[0];
        if (scan.recommendations && typeof scan.recommendations === 'string') {
            try { scan.recommendations = JSON.parse(scan.recommendations); } catch { scan.recommendations = []; }
        }

        res.status(200).json({ success: true, data: scan });
    } catch (error) {
        console.error('Get scan by ID error:', error);
        res.status(500).json({ success: false, message: 'Failed to get soil scan' });
    }
};

export const predictSoilType = async (req, res) => {
    try {
        if (!req.body || req.body.length === 0) {
            return res.status(400).json({ success: false, message: 'No image data provided' });
        }

        const tempFileName = `temp_${crypto.randomBytes(8).toString('hex')}.jpg`;
        const uploadsDir = path.join(BACKEND_DIR, 'uploads');
        const tempFilePath = path.join(uploadsDir, tempFileName);

        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        fs.writeFileSync(tempFilePath, req.body);

        const pythonExe = getPythonExecutable();
        const pythonScript = path.join(PROJECT_ROOT, 'soil_predict.py');
        const pythonProcess = spawn(pythonExe, [
            pythonScript,
            tempFilePath
        ]);

        let predictionResult = '';
        let errorOutput = '';
        let responseSent = false;

        pythonProcess.stdout.on('data', (data) => {
            predictionResult += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });

        pythonProcess.on('error', (error) => {
            try {
                fs.unlinkSync(tempFilePath);
            } catch (e) {
                console.log('Could not delete temp file:', e.message);
            }

            console.error('Python process error:', error);
            responseSent = true;
            res.status(500).json({
                success: false,
                message: `Prediction failed: could not start Python executable "${pythonExe}". ${error.message}`,
            });
        });

        pythonProcess.on('close', (code) => {
            if (responseSent) return;

            try {
                fs.unlinkSync(tempFilePath);
            } catch (e) {
                console.log('Could not delete temp file:', e.message);
            }

            if (code !== 0) {
                console.error('Python prediction error:', errorOutput);
                return res.status(500).json({ success: false, message: 'Prediction failed: ' + errorOutput });
            }

            try {
                const jsonStart = predictionResult.indexOf('{');
                const jsonEnd = predictionResult.lastIndexOf('}');
                if (jsonStart === -1 || jsonEnd === -1 || jsonStart > jsonEnd) {
                    throw new Error('No valid JSON found in output');
                }
                const jsonString = predictionResult.substring(jsonStart, jsonEnd + 1);
                const result = JSON.parse(jsonString);
                res.json(result);
            } catch (parseError) {
                console.error('Parse error:', parseError, 'Output:', predictionResult);
                res.status(500).json({ success: false, message: 'Invalid prediction response' });
            }
        });

    } catch (error) {
        console.error('Predict soil type error:', error);
        res.status(500).json({ success: false, message: 'Failed to predict soil type: ' + error.message });
    }
};
