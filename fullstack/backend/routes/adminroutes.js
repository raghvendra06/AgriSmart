import express from 'express';
import { 
    getAllUsers, deleteUser, updateMarketPrice, getAllTransactions,
    getAllDeliveryAgents, addDeliveryAgent, deleteDeliveryAgent 
} from '../controllers/admincontroller.js';
import { protect, isAdmin } from '../middleware/authmiddleware.js';

const router = express.Router();

router.get('/users', protect, isAdmin, getAllUsers);
router.delete('/users/:userId', protect, isAdmin, deleteUser);
router.post('/market-prices', protect, isAdmin, updateMarketPrice);
router.get('/transactions', protect, isAdmin, getAllTransactions);

// Delivery Agents
router.get('/delivery-agents', protect, isAdmin, getAllDeliveryAgents);
router.post('/delivery-agents', protect, isAdmin, addDeliveryAgent);
router.delete('/delivery-agents/:agentId', protect, isAdmin, deleteDeliveryAgent);

export default router;
