import express from 'express';
import {
    createListing, getMyListings, updateListing, deleteListing,
    approveListing, rejectListing, getAllListingsAdmin,
} from '../controllers/cropcontroller.js';
import { protect, isFarmer, isAdmin } from '../middleware/authmiddleware.js';

const router = express.Router();

router.get('/admin', protect, isAdmin, getAllListingsAdmin);
router.post('/', protect, isFarmer, createListing);
router.get('/my', protect, isFarmer, getMyListings);
router.put('/:cropId', protect, isFarmer, updateListing);
router.delete('/:cropId', protect, isFarmer, deleteListing);
router.patch('/:cropId/approve', protect, isAdmin, approveListing);
router.patch('/:cropId/reject', protect, isAdmin, rejectListing);

export default router;