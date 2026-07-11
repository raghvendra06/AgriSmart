import express from 'express';
import { getFarmerDashboard, getBuyerDashboard, getAdminDashboard } from '../controllers/dashboardcontroller.js';
import { protect, isFarmer, isBuyer, isAdmin } from '../middleware/authmiddleware.js';

const router = express.Router();

router.get('/farmer', protect, isFarmer, getFarmerDashboard);
router.get('/buyer', protect, isBuyer, getBuyerDashboard);
router.get('/admin', protect, isAdmin, getAdminDashboard);

export default router;