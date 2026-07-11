import express from 'express';
import {
    placeOrder, getBuyerOrders, getFarmerOrders,
    getOrderById, updateOrderStatus, markOrderReceived,
    markReadyForDispatch,
} from '../controllers/ordercontroller.js';
import { protect, isFarmer, isBuyer } from '../middleware/authmiddleware.js';

const router = express.Router();

router.post('/', protect, isBuyer, placeOrder);
router.get('/buyer', protect, isBuyer, getBuyerOrders);
router.get('/farmer', protect, isFarmer, getFarmerOrders);
router.get('/:transactionId', protect, getOrderById);
router.patch('/:transactionId/status', protect, updateOrderStatus);
router.patch('/:transactionId/received', protect, isBuyer, markOrderReceived);
router.patch('/:transactionId/dispatch', protect, isFarmer, markReadyForDispatch);

export default router;
