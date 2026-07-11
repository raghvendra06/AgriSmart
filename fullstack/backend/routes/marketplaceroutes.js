import express from 'express';
import {
    getMarketplace, getCropDetail, getMarketPrices, submitReview,
} from '../controllers/marketplacecontroller.js';
import { protect, isBuyer } from '../middleware/authmiddleware.js';

const router = express.Router();

router.get('/prices', getMarketPrices);
router.get('/', getMarketplace);
router.get('/:cropId', getCropDetail);
router.post('/:cropId/review', protect, isBuyer, submitReview);

export default router;